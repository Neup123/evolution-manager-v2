import { useEffect, useMemo, useRef, useState } from "react";

import {
  type EventIntegration, type EventSaveIssue, type EventSettingsDraft, type PublicEventSettings, type StoredEventSettings,
  parseEventSettings, planEventSave, publicEventSettings, sameEventSettings, withLegacyWebhookMirror,
} from "../../events/event-settings";
import { getProvider, getToken, TOKEN_ID } from "../token";
import { getScopedJson, postScopedConfigurationJson, safeApiBase, verifyScopedInstanceIdentity, type ScopedInstanceIdentity } from "./scoped-request";

type SettingsStatus = "loading" | "ready" | "saving" | "unavailable" | "changed" | "unknown";
type Identity = { id: string; name: string; token: string; integration: string };
export type EventSettingsScope = { marker: symbol; identity: ScopedInstanceIdentity; integration: string };
type Scope = EventSettingsScope;
type View = { marker: symbol | null; status: SettingsStatus; snapshot: PublicEventSettings | null };
type SaveResult = "saved" | "held" | "unavailable" | "changed" | "unknown";
const initialView: View = { marker: null, status: "loading", snapshot: null };

function configPath(kind: EventIntegration, instanceName: string, save: boolean): string {
  const operation = kind === "webhook" ? (save ? "set-many" : "find-all") : (save ? "set" : "find");
  return `${kind}/${operation}/${encodeURIComponent(instanceName)}`;
}

async function currentSnapshot(kind: EventIntegration, scope: Scope, signal: AbortSignal, current: () => boolean): Promise<StoredEventSettings | null> {
  if (!current() || signal.aborted) return null;
  const { baseURL, instanceName, instanceId, instanceToken } = scope.identity;
  if (!instanceName || instanceName === "." || instanceName === ".." || safeApiBase(baseURL) !== baseURL) return null;
  const response = await getScopedJson(baseURL, configPath(kind, instanceName, false), instanceToken, signal);
  if (!current() || signal.aborted) return null;
  const parsed = parseEventSettings(kind, instanceId, response);
  if (!parsed || parsed.kind !== "webhook") return parsed;
  try {
    const legacy = await getScopedJson(baseURL, `webhook/find/${encodeURIComponent(instanceName)}`, instanceToken, signal);
    return current() && !signal.aborted ? withLegacyWebhookMirror(parsed, instanceId, legacy) : null;
  } catch {
    // The full canonical list is still available for review; a write cannot
    // reconcile an unverified legacy target or opaque metadata.
    return current() && !signal.aborted ? parsed : null;
  }
}

export async function readCurrentEventSettings(kind: EventIntegration, scope: EventSettingsScope, signal: AbortSignal, current: () => boolean): Promise<StoredEventSettings | null> {
  try {
    if (!await verifyScopedInstanceIdentity(scope.identity, scope.integration, signal, current)) return null;
    return await currentSnapshot(kind, scope, signal, current);
  } catch {
    return null;
  }
}

type SaveObservation = { status: "saved"; settings: StoredEventSettings } | { status: Exclude<SaveResult, "saved"> };

/** Same single explicit transaction intent used by the UI and mock-fetch
 * fixture. No write when current identity or reviewed baseline cannot be
 * verified; no blind replay after a POST or inconsistent readback. */
export async function saveCurrentEventSettings(kind: EventIntegration, scope: EventSettingsScope, original: StoredEventSettings,
    draft: EventSettingsDraft, signal: AbortSignal, current: () => boolean): Promise<SaveObservation> {
  const planned = planEventSave(kind, original, draft);
  if (planned.issue !== null) return { status: "held" };
  let sent = false;
  try {
    const fresh = await readCurrentEventSettings(kind, scope, signal, current);
    if (!fresh || !current() || signal.aborted) return { status: "unavailable" };
    if (!sameEventSettings(original, fresh, true)) return { status: "changed" };
    if (!current() || signal.aborted) return { status: "unavailable" };
    sent = true;
    const response = await postScopedConfigurationJson(scope.identity.baseURL,
      configPath(kind, scope.identity.instanceName, true), scope.identity.instanceToken, signal, JSON.stringify(planned.body));
    // Do not display or retain the response body. Exact fresh readback,
    // not merely a 2xx or a toast, establishes the saved result.
    if (response.status !== 201 || !current() || signal.aborted) return { status: "unknown" };
    const readback = await currentSnapshot(kind, scope, signal, current);
    if (!readback || !current() || signal.aborted || !sameEventSettings(planned.expected, readback, false)) return { status: "unknown" };
    return { status: "saved", settings: readback };
  } catch {
    return { status: sent ? "unknown" : "unavailable" };
  }
}

/**
 * Four post-create API editors only. Credentials and opaque webhook metadata
 * remain transient in this mounted owner; no query cache key/data, logs, or
 * browser persistence. Scope is checked before each request and readback.
 * A pre-save fresh read detects intervening changes; the present API has no
 * conditional-write/CAS contract, so this is not a concurrency guarantee.
 */
export function useScopedEventSettings(kind: EventIntegration, instance: Identity | null, routeInstanceId: string | undefined) {
  const apiUrl = getToken(TOKEN_ID.API_URL);
  const accountToken = getToken(TOKEN_ID.TOKEN);
  const provider = getProvider();
  const accountEpoch = localStorage.getItem("campaign.draftCredentialScope");
  const baseURL = safeApiBase(apiUrl);
  const mounted = useRef({ apiUrl, accountToken, provider, accountEpoch, invalid: false });
  if (mounted.current.apiUrl !== apiUrl || mounted.current.accountToken !== accountToken || mounted.current.provider !== provider || mounted.current.accountEpoch !== accountEpoch) {
    mounted.current.invalid = true;
  }
  const accountCurrent = !mounted.current.invalid;
  const [revision, setRevision] = useState(0);
  const instanceId = instance?.id;
  const instanceName = instance?.name;
  const instanceToken = instance?.token;
  const integration = instance?.integration;
  const scope = useMemo<Scope | null>(() =>
    accountCurrent && provider === "api" && baseURL && accountToken && instanceId &&
    instanceId === routeInstanceId && instanceName && instanceName !== "." && instanceName !== ".." && instanceToken && integration
      ? { marker: Symbol(`event-settings-${kind}-${revision}`), identity: { baseURL, accountToken, instanceId, instanceName, instanceToken }, integration }
      : null,
    [accountCurrent, provider, baseURL, accountToken, instanceId, routeInstanceId, instanceName, instanceToken, integration, kind, revision]);
  const active = useRef<Scope | null>(null);
  active.current = scope;
  const baseline = useRef<{ owner: Scope; settings: StoredEventSettings } | null>(null);
  const controller = useRef<{ owner: Scope; request: AbortController } | null>(null);
  const inFlight = useRef(false);
  const [view, setView] = useState<View>(initialView);

  const sameAccount = () => !mounted.current.invalid && getToken(TOKEN_ID.API_URL) === mounted.current.apiUrl &&
    getToken(TOKEN_ID.TOKEN) === mounted.current.accountToken && getProvider() === mounted.current.provider &&
    localStorage.getItem("campaign.draftCredentialScope") === mounted.current.accountEpoch;
  const isCurrent = (owner: Scope) => active.current === owner && sameAccount();

  useEffect(() => {
    const onStorage = () => {
      if (sameAccount()) return;
      mounted.current.invalid = true;
      active.current = null;
      baseline.current = null;
      controller.current?.request.abort();
      setView({ marker: null, status: "unavailable", snapshot: null });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // mounted is a constant account owner for this lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    baseline.current = null;
    if (!scope) {
      setView({ marker: null, status: "unavailable", snapshot: null });
      return;
    }
    active.current = scope;
    const request = new AbortController();
    controller.current = { owner: scope, request };
    const current = () => isCurrent(scope) && !request.signal.aborted;
    setView({ marker: scope.marker, status: "loading", snapshot: null });
    async function read() {
      if (!scope) return;
      try {
        const settings = await readCurrentEventSettings(kind, scope, request.signal, current);
        if (!settings) throw new Error("Settings unverified");
        if (!current()) return;
        baseline.current = { owner: scope, settings };
        setView({ marker: scope.marker, status: "ready", snapshot: publicEventSettings(settings) });
      } catch {
        if (current()) setView({ marker: scope.marker, status: "unavailable", snapshot: null });
      }
    }
    read();
    return () => {
      request.abort();
      if (controller.current?.owner === scope) {
        controller.current.request.abort();
        controller.current = null;
      }
      if (baseline.current?.owner === scope) baseline.current = null;
      if (active.current === scope) active.current = null;
    };
    // Only the exact immutable scope/config kind starts a read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, kind]);

  const shown = scope && isCurrent(scope) && view.marker === scope.marker ? view : {
    marker: scope?.marker ?? null, status: scope && sameAccount() ? "loading" as const : "unavailable" as const, snapshot: null,
  };

  function issue(draft: EventSettingsDraft): EventSaveIssue | null {
    if (!scope || !isCurrent(scope) || shown.status !== "ready" || !baseline.current || baseline.current.owner !== scope) return "unavailable";
    return planEventSave(kind, baseline.current.settings, draft).issue;
  }

  async function save(draft: EventSettingsDraft): Promise<SaveResult> {
    if (!scope || !isCurrent(scope) || inFlight.current || shown.status !== "ready" ||
        !baseline.current || baseline.current.owner !== scope) return "held";
    const original = baseline.current.settings;
    const planned = planEventSave(kind, original, draft);
    if (planned.issue !== null) return "held";
    const request = new AbortController();
    controller.current = { owner: scope, request };
    const current = () => isCurrent(scope) && !request.signal.aborted;
    const snapshot = shown.snapshot;
    inFlight.current = true;
    setView({ marker: scope.marker, status: "saving", snapshot });
    const finish = (status: "unavailable" | "changed" | "unknown"): SaveResult => {
      if (current()) {
        baseline.current = null;
        setView({ marker: scope.marker, status, snapshot });
      }
      return status;
    };
    try {
      const result = await saveCurrentEventSettings(kind, scope, original, draft, request.signal, current);
      if (result.status === "saved" && current()) {
        baseline.current = { owner: scope, settings: result.settings };
        setView({ marker: scope.marker, status: "ready", snapshot: publicEventSettings(result.settings) });
        return "saved";
      }
      if (result.status === "held") {
        if (current()) setView({ marker: scope.marker, status: "ready", snapshot });
        return "held";
      }
      return finish(result.status === "saved" ? "unknown" : result.status);
    } finally {
      inFlight.current = false;
      if (controller.current?.request === request) controller.current = null;
    }
  }

  function reload() {
    if (!scope || !isCurrent(scope) || inFlight.current) return;
    baseline.current = null;
    setRevision((value) => value + 1);
  }

  return { ...shown, canRead: !!scope && isCurrent(scope), issue, save, reload };
}

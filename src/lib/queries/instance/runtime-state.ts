import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";

import { parsePublicationCapabilities, type PublicationCapabilities } from "../../messages/structured-message-compose";

import { getProvider, getToken, newDraftCredentialScope, TOKEN_ID } from "../token";
import { getScopedJson, safeApiBase, verifyScopedBaileysIdentity } from "./scoped-request";

export type NativeSocketStatus = "idle" | "connecting" | "open" | "closing" | "reconnecting" | "closed" | "destroyed";
export type RuntimeAuthStore = "provider-files" | "redis" | "database";
export type RuntimeLoginFailureKind =
  | "logged-out"
  | "temporarily-banned"
  | "locked"
  | "banned"
  | "client-outdated"
  | "bad-client"
  | "server-error"
  | "unknown";

export type RuntimeLoginFailure = { kind: RuntimeLoginFailureKind; expiresAt: string | null };
export type BaileysRuntime = {
  version: string | null;
  nativeSocketStatus: NativeSocketStatus | null;
  sendReady: boolean | null;
  authStore: RuntimeAuthStore | null;
  nativeLifecycleEnabled: boolean | null;
  loginFailure: RuntimeLoginFailure | null;
  passkeyRequired: true | null;
};
export type InstanceRuntime = { state: NativeSocketStatus | null; baileys: BaileysRuntime | null; publications?: PublicationCapabilities };
type ScopedRuntimeRead = { snapshot: InstanceRuntime; identityVerified: true };

const socketStatuses: readonly NativeSocketStatus[] = ["idle", "connecting", "open", "closing", "reconnecting", "closed", "destroyed"];
const authStores: readonly RuntimeAuthStore[] = ["provider-files", "redis", "database"];
const failureKinds: readonly RuntimeLoginFailureKind[] = [
  "logged-out", "temporarily-banned", "locked", "banned", "client-outdated", "bad-client", "server-error", "unknown",
];
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
function known<T extends string>(value: unknown, values: readonly T[]): T | null {
  return typeof value === "string" && values.includes(value as T) ? value as T : null;
}
function reportedState(value: unknown): NativeSocketStatus | null {
  return value === "close" ? "closed" : known(value, socketStatuses);
}
function expiry(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return null;
  return Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value ? value : null;
}
function failure(value: unknown): RuntimeLoginFailure | null {
  const item = record(value);
  if (!item) return null;
  const kind = known(item.kind, failureKinds);
  if (!kind || typeof item.reason !== "number" || !Number.isSafeInteger(item.reason) || item.reason < 0) return null;
  return { kind, expiresAt: kind === "temporarily-banned" ? expiry(item.expiresAt) : null };
}

/** Consume only documented, current-instance evidence; never infer readiness from version or socket open. */
export function parseInstanceRuntime(value: unknown, expectedName: string): InstanceRuntime | null {
  const instance = record(record(value)?.instance);
  if (!instance || instance.instanceName !== expectedName) return null;
  const state = reportedState(instance.state);
  const publications = parsePublicationCapabilities(instance.baileysPublications);
  const payload = record(instance.baileys);
  if (!payload) return { state, baileys: null, ...(publications ? { publications } : {}) };
  const nativeSocketStatus = known(payload.nativeSocketStatus, socketStatuses);
  const version = typeof payload.version === "string" && payload.version.length <= 32 && /^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/.test(payload.version)
    ? payload.version : null;
  const sendReady = payload.sendReady === false ? false :
    payload.sendReady === true && version !== null && nativeSocketStatus === "open" && state === "open" &&
    payload.passkeyRequired === null && payload.loginFailure === null &&
    (payload.authStore === null || known(payload.authStore, authStores) !== null) &&
    (payload.nativeLifecycleEnabled === null || typeof payload.nativeLifecycleEnabled === "boolean") ? true : null;
  return {
    state,
    ...(publications ? { publications } : {}),
    baileys: {
      version,
      nativeSocketStatus,
      sendReady,
      authStore: known(payload.authStore, authStores),
      nativeLifecycleEnabled: typeof payload.nativeLifecycleEnabled === "boolean" ? payload.nativeLifecycleEnabled : null,
      loginFailure: failure(payload.loginFailure),
      passkeyRequired: payload.passkeyRequired === true ? true : null,
    },
  };
}

type RuntimeArgs = { instanceId?: string; instanceName?: string; instanceToken?: string; enabled: boolean };

export function useInstanceRuntime({ instanceId, instanceName, instanceToken, enabled }: RuntimeArgs) {
  const apiUrl = getToken(TOKEN_ID.API_URL);
  const accountToken = getToken(TOKEN_ID.TOKEN);
  const provider = getProvider();
  const baseURL = safeApiBase(apiUrl);
  const mountedAccount = useRef({ apiUrl, accountToken, provider, invalid: false });
  if (mountedAccount.current.apiUrl !== apiUrl || mountedAccount.current.accountToken !== accountToken ||
      mountedAccount.current.provider !== provider) mountedAccount.current.invalid = true;
  const accountCurrent = !mountedAccount.current.invalid;
  // A fresh non-secret request scope for each mounted identity/credential
  // combination. Never put a credential in a React Query key or cache it as data.
  const scope = useMemo(() => accountCurrent && provider === "api" && instanceId && instanceName && baseURL && accountToken
    ? newDraftCredentialScope() + (instanceToken ? ":instance" : ":none") : "",
    [accountCurrent, provider, instanceId, instanceName, instanceToken, baseURL, accountToken]);
  const activeScope = useRef("");
  activeScope.current = scope;
  const canRead = enabled && !!scope && !!instanceToken;
  const query = useQuery<ScopedRuntimeRead | null>({
    queryKey: ["instance", "connectionState", instanceId, instanceName, scope],
    queryFn: async ({ signal }) => {
      if (!canRead || !instanceId || !instanceName || !instanceToken || !accountToken || !baseURL) return null;
      const isCurrent = () => {
        if (getToken(TOKEN_ID.API_URL) !== apiUrl || getToken(TOKEN_ID.TOKEN) !== accountToken || getProvider() !== provider) {
          mountedAccount.current.invalid = true;
          return false;
        }
        return !mountedAccount.current.invalid && activeScope.current === scope && !signal.aborted;
      };
      if (!isCurrent()) return null;
      try {
        // Existing InstanceContext may briefly contain cached metadata from
        // another login. Resolve this exact instance once with the captured
        // account/base before using any instance credential.
        if (!await verifyScopedBaileysIdentity({ baseURL, accountToken, instanceId, instanceName, instanceToken }, signal, isCurrent)) return null;
        if (!isCurrent()) return null;
        if (instanceName === "." || instanceName === "..") return null;
        const response = await getScopedJson(baseURL, `instance/connectionState/${encodeURIComponent(instanceName)}`, instanceToken, signal);
        const snapshot = isCurrent() ? parseInstanceRuntime(response, instanceName) : null;
        return snapshot ? { snapshot, identityVerified: true } : null;
      } catch {
        if (!isCurrent()) return null;
        // Never retain an error object, response body, or raw provider
        // diagnostic (which can contain credentials) in the query cache.
        throw new Error("Instance connection details unavailable");
      }
    },
    enabled: canRead,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const identityVerified = canRead && !query.isFetching && !query.isError && query.data?.identityVerified === true;
  return { ...query, scope, canRead, identityVerified };
}

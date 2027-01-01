import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";

import { getProvider, getToken, newDraftCredentialScope, TOKEN_ID } from "../token";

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
export type InstanceRuntime = { state: NativeSocketStatus | null; baileys: BaileysRuntime | null };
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
  const payload = record(instance.baileys);
  if (!payload) return { state, baileys: null };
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

// The existing shared api interceptor reads a mutable baseURL at request time.
// Use a fixed-base, redirect-rejecting read so a credential is never forwarded
// to a different host; preserve the existing 30-second bounded request time.
function safeApiBase(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password || url.search || url.hash) return null;
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    return url.href;
  } catch {
    return null;
  }
}

async function getRuntimeJson(baseURL: string, path: string, apikey: string, signal: AbortSignal, instanceId?: string): Promise<unknown> {
  const url = new URL(path, baseURL);
  if (instanceId !== undefined) url.searchParams.set("instanceId", instanceId);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, 30000);
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  try {
    const response = await fetch(url, {
      method: "GET", headers: { apikey }, credentials: "omit", redirect: "error", cache: "no-store", signal: controller.signal,
    });
    if (!response.ok) throw new Error("Instance connection read rejected");
    return await response.json() as unknown;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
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
        const identity = await getRuntimeJson(baseURL, "instance/fetchInstances", accountToken, signal, instanceId);
        if (!isCurrent()) return null;
        const rows = Array.isArray(identity) ? identity : [identity];
        const verified = rows.length === 1 ? record(rows[0]) : null;
        if (!verified || verified.id !== instanceId || verified.name !== instanceName ||
            verified.token !== instanceToken || verified.integration !== "WHATSAPP-BAILEYS") return null;
        if (!isCurrent()) return null;
        if (instanceName === "." || instanceName === "..") return null;
        const response = await getRuntimeJson(baseURL, `instance/connectionState/${encodeURIComponent(instanceName)}`, instanceToken, signal);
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

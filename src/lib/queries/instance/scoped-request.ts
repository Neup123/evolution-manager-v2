// Reuse the fixed-base, redirect-rejecting reads originally introduced for
// instance readiness. Neither account nor instance credentials enter a query
// key, response projection, URL, or retained error object.
export function safeApiBase(value: string | null): string | null {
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

type ScopedRequest = {
  baseURL: string;
  path: string;
  apikey: string;
  signal: AbortSignal;
  query?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
};

async function requestJson({ baseURL, path, apikey, signal, query, body, timeoutMs = 30000 }: ScopedRequest): Promise<{ status: number; body: unknown }> {
  const base = new URL(baseURL);
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || url.username || url.password || url.hash)
    throw new Error("Invalid scoped request destination");
  if (query) for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, timeoutMs);
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  try {
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? { apikey } : { apikey, "content-type": "application/json" },
      ...(body === undefined ? {} : { body }),
      credentials: "omit", redirect: "error", cache: "no-store", signal: controller.signal,
    });
    if (body === undefined && !response.ok) throw new Error("Scoped read rejected");
    try {
      return { status: response.status, body: await response.json() as unknown };
    } catch {
      if (body === undefined) throw new Error("Scoped read malformed");
      return { status: response.status, body: null };
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

export async function getScopedJson(baseURL: string, path: string, apikey: string, signal: AbortSignal, query?: Record<string, string>): Promise<unknown> {
  return (await requestJson({ baseURL, path, apikey, signal, query })).body;
}

export async function postScopedJson(baseURL: string, path: string, apikey: string, signal: AbortSignal, body: string): Promise<{ status: number; body: unknown }> {
  // The checked publication lane can include bounded recipient/group proof,
  // pacing, and the native send deadline. Client expiry is never proof of no send.
  return await requestJson({ baseURL, path, apikey, signal, body, timeoutMs: 600000 });
}

export type ScopedInstanceIdentity = {
  baseURL: string;
  accountToken: string;
  instanceId: string;
  instanceName: string;
  instanceToken: string;
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

// Integration settings use the same exact account/instance proof, without
// pretending all existing instance integrations are Baileys.
export async function verifyScopedInstanceIdentity(identity: ScopedInstanceIdentity, integration: string, signal: AbortSignal, isCurrent: () => boolean): Promise<boolean> {
  if (!isCurrent() || signal.aborted) return false;
  const result = await getScopedJson(identity.baseURL, "instance/fetchInstances", identity.accountToken, signal, { instanceId: identity.instanceId });
  if (!isCurrent() || signal.aborted) return false;
  const rows = Array.isArray(result) ? result : [result];
  const verified = rows.length === 1 ? record(rows[0]) : null;
  return !!verified && verified.id === identity.instanceId && verified.name === identity.instanceName &&
    verified.token === identity.instanceToken && verified.integration === integration && !!integration;
}

export async function verifyScopedBaileysIdentity(identity: ScopedInstanceIdentity, signal: AbortSignal, isCurrent: () => boolean): Promise<boolean> {
  return await verifyScopedInstanceIdentity(identity, "WHATSAPP-BAILEYS", signal, isCurrent);
}

export async function postScopedConfigurationJson(baseURL: string, path: string, apikey: string, signal: AbortSignal, body: string): Promise<{ status: number; body: unknown }> {
  return await requestJson({ baseURL, path, apikey, signal, body });
}

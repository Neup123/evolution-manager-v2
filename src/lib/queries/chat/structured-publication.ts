import {
  classifyPublicationResponse, createPublicationLatch, deviceTimeZone, isCanonicalPublicationTarget, publicationDisplayName,
  supportsPublication, type PublicationKind, type PublicationLatch, type PublicationOutcome,
  type PublicationAttempt, type RejectionReason, type VerifiedPublicationTarget,
} from "../../messages/structured-message-compose";

import type { Instance } from "@/types/evolution.types";

import { parseInstanceRuntime } from "../instance/runtime-state";
import { getScopedJson, postScopedJson, safeApiBase, verifyScopedBaileysIdentity, type ScopedInstanceIdentity } from "../instance/scoped-request";
import { getProvider, getToken, newDraftCredentialScope, TOKEN_ID } from "../token";

type AccountIdentity = { apiUrl: string; baseURL: string; accountToken: string; loginEpoch: string | null };
export type PublicationOwner = Readonly<{ epoch: string; server: string; latch: PublicationLatch }>;
type ActiveOwner = { account: AccountIdentity; owner: PublicationOwner };
let activeOwner: ActiveOwner | null = null;

function currentAccount(): AccountIdentity | null {
  try {
    const apiUrl = getToken(TOKEN_ID.API_URL);
    const accountToken = getToken(TOKEN_ID.TOKEN);
    const baseURL = safeApiBase(apiUrl);
    if (!apiUrl || !baseURL || !accountToken || getProvider() !== "api") return null;
    // Existing login flow already rotates this non-secret epoch. No storage is
    // created here, and actual account/base credentials are still compared.
    return { apiUrl, baseURL, accountToken, loginEpoch: localStorage.getItem("campaign.draftCredentialScope") };
  } catch {
    return null;
  }
}

function sameAccount(a: AccountIdentity, b: AccountIdentity | null): boolean {
  return !!b && a.apiUrl === b.apiUrl && a.baseURL === b.baseURL &&
    a.accountToken === b.accountToken && a.loginEpoch === b.loginEpoch;
}

/** One in-memory owner across operator chat navigation. Credentials remain
 * private to this read/write boundary, never returned as UI keys or data. */
export function getPublicationOwner(enabled: boolean): PublicationOwner | null {
  if (!enabled) return null;
  const account = currentAccount();
  if (!account) {
    activeOwner = null;
    return null;
  }
  if (!activeOwner || !sameAccount(activeOwner.account, account)) {
    try {
      const owner = Object.freeze({ epoch: newDraftCredentialScope(), server: account.baseURL, latch: createPublicationLatch() });
      activeOwner = { account, owner };
    } catch {
      activeOwner = null;
      return null;
    }
  }
  return activeOwner.owner;
}

export function isPublicationOwnerCurrent(owner: PublicationOwner): boolean {
  return activeOwner?.owner === owner && sameAccount(activeOwner.account, currentAccount());
}

export function publicationTargetKey(owner: PublicationOwner, instanceId: string, remoteJid: string): string {
  return JSON.stringify([owner.epoch, owner.server, instanceId, remoteJid]);
}

export type PublicationRoute = {
  instance: Instance | null;
  routeInstanceId?: string;
  remoteJid?: string;
  pathname: string;
  runtimeScope: string;
};

type PublicationScope = Readonly<ScopedInstanceIdentity & {
  owner: PublicationOwner;
  account: AccountIdentity;
  remoteJid: string;
  pathname: string;
  browserPath: string;
  runtimeScope: string;
}>;

function safeInstanceName(name: unknown): name is string {
  if (typeof name !== "string" || !name || name.length > 128 || name !== name.trim() || name === "." || name === ".." ||
      ["/", "\\", "?", "#", "%"].some((part) => name.includes(part))) return false;
  for (const character of name) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  return true;
}

export function publicationRouteEligible(route: PublicationRoute): boolean {
  const instance = route.instance;
  return !!instance && !!route.routeInstanceId && instance.id === route.routeInstanceId &&
    instance.integration === "WHATSAPP-BAILEYS" && safeInstanceName(instance.name) &&
    typeof instance.token === "string" && !!instance.token && isCanonicalPublicationTarget(route.remoteJid);
}

// The scope contains credentials only in the private request closure/ref, not
// React state, query cache, URL, or rendered props.
export function capturePublicationScope(owner: PublicationOwner, route: PublicationRoute): PublicationScope | null {
  const active = activeOwner;
  if (!active || active.owner !== owner || !sameAccount(active.account, currentAccount()) ||
      !publicationRouteEligible(route) || !route.runtimeScope || !route.instance || !route.remoteJid) return null;
  return Object.freeze({
    baseURL: active.account.baseURL, accountToken: active.account.accountToken,
    owner, account: active.account, instanceId: route.instance.id, instanceName: route.instance.name,
    instanceToken: route.instance.token, remoteJid: route.remoteJid, pathname: route.pathname,
    browserPath: window.location.pathname, runtimeScope: route.runtimeScope,
  });
}

export function isPublicationScopeCurrent(scope: PublicationScope, route: PublicationRoute): boolean {
  return activeOwner?.owner === scope.owner && sameAccount(scope.account, currentAccount()) &&
    publicationRouteEligible(route) && route.instance?.id === scope.instanceId &&
    route.instance?.name === scope.instanceName && route.instance?.token === scope.instanceToken &&
    route.remoteJid === scope.remoteJid && route.pathname === scope.pathname &&
    window.location.pathname === scope.browserPath && route.runtimeScope === scope.runtimeScope;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

type TargetCheck = { target: VerifiedPublicationTarget } | { reason: RejectionReason };

export async function verifyPublicationTarget(
  scope: PublicationScope, kind: PublicationKind, signal: AbortSignal, isCurrent: () => boolean,
): Promise<TargetCheck> {
  const current = () => isCurrent() && !signal.aborted;
  if (!current()) return { reason: "scope" };
  try {
    // Exact current account -> instance binding, then same-instance feature and
    // readiness evidence, then the existing scoped unique Chat row read.
    if (!await verifyScopedBaileysIdentity(scope, signal, current)) return { reason: "scope" };
    const state = await getScopedJson(scope.baseURL, `instance/connectionState/${encodeURIComponent(scope.instanceName)}`, scope.instanceToken, signal);
    if (!current()) return { reason: "scope" };
    const runtime = parseInstanceRuntime(state, scope.instanceName);
    if (!runtime?.publications || !supportsPublication(runtime.publications, kind)) return { reason: "unsupported" };
    if (runtime.baileys?.sendReady !== true) return { reason: "not-ready" };
    const chat = record(await getScopedJson(scope.baseURL, `chat/findChatByRemoteJid/${encodeURIComponent(scope.instanceName)}`,
      scope.instanceToken, signal, { remoteJid: scope.remoteJid }));
    if (!current() || !chat || chat.instanceId !== scope.instanceId || chat.remoteJid !== scope.remoteJid ||
        typeof chat.id !== "string" || !chat.id.trim() || chat.id.length > 256) return { reason: "scope" };
    const displayName = publicationDisplayName(chat.name);
    // A group without a verified friendly label is not a suitable human review.
    if (scope.remoteJid.endsWith("@g.us") && !displayName) return { reason: "scope" };
    return { target: Object.freeze({
      instanceId: scope.instanceId, instanceName: scope.instanceName, remoteJid: scope.remoteJid,
      chatId: chat.id, displayName, capabilities: runtime.publications,
    }) };
  } catch {
    return { reason: "scope" };
  }
}

export async function publishReviewedMessage(
  scope: PublicationScope, attempt: PublicationAttempt, isCurrent: () => boolean,
): Promise<PublicationOutcome> {
  // Only the exact physical attempt owned by this scope may enter the adapter,
  // and a second invocation of that attempt cannot initiate another POST.
  if (attempt.key !== publicationTargetKey(scope.owner, scope.instanceId, scope.remoteJid) || !scope.owner.latch.claim(attempt))
    return { kind: "uncertain", reason: "unknown" };
  const review = attempt.review;
  const rejected = (reason: RejectionReason): PublicationOutcome => ({ kind: "rejected", reason });
  if (!isCurrent() || review.target.instanceId !== scope.instanceId ||
      review.target.instanceName !== scope.instanceName || review.target.remoteJid !== scope.remoteJid ||
      review.request.number !== scope.remoteJid || !Object.isFrozen(review.request) ||
      (review.kind === "event" && deviceTimeZone() !== review.zone)) return rejected("scope");

  // A fresh scoped preflight before each single user-confirmed POST. This read
  // has no provider mutation; server still checks actual recipient and safety.
  const controller = new AbortController();
  const checked = await verifyPublicationTarget(scope, review.kind, controller.signal, isCurrent);
  if ("reason" in checked) return rejected(checked.reason);
  if (!isCurrent() || checked.target.chatId !== review.target.chatId || checked.target.displayName !== review.target.displayName ||
      (review.kind === "event" && deviceTimeZone() !== review.zone)) return rejected("scope");
  if (review.kind === "poll" && review.request.allowAddOption && !checked.target.capabilities.pollAddOption) return rejected("unsupported");
  const route = review.kind === "poll" ? "sendTypedPoll" : "sendEvent";
  try {
    // The physical latch is already owned by the UI before entry. Once this
    // POST is attempted, no client abort/error can be interpreted as no-send.
    const response = await postScopedJson(scope.baseURL, `message/${route}/${encodeURIComponent(scope.instanceName)}`,
      scope.instanceToken, controller.signal, JSON.stringify(review.request));
    return classifyPublicationResponse(response.status, response.body, review);
  } catch {
    return { kind: "uncertain", reason: "unknown" };
  }
}

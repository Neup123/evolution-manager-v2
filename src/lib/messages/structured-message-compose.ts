import type { StructuredMessageView } from "./structured-message-display";

export type PublicationKind = "poll" | "event";
export type PublicationCapabilities = Readonly<{
  checkedTextPoll: boolean;
  checkedEvent: boolean;
  pollAddOption: boolean;
}>;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

export function parsePublicationCapabilities(value: unknown): PublicationCapabilities | null {
  const item = record(value);
  if (!item || !exactKeys(item, ["checkedTextPoll", "checkedEvent", "pollAddOption"]) ||
      typeof item.checkedTextPoll !== "boolean" || typeof item.checkedEvent !== "boolean" ||
      typeof item.pollAddOption !== "boolean" || (item.pollAddOption && !item.checkedTextPoll)) return null;
  return Object.freeze({ checkedTextPoll: item.checkedTextPoll, checkedEvent: item.checkedEvent, pollAddOption: item.pollAddOption });
}

export function isCanonicalPublicationTarget(value: unknown): value is string {
  return typeof value === "string" && value.length <= 100 && value === value.trim() &&
    /^(?:[1-9][0-9]{1,14}@s\.whatsapp\.net|[0-9]+(?:-[0-9]+)?@g\.us)$/.test(value);
}

export function supportsPublication(capabilities: PublicationCapabilities | null | undefined, kind: PublicationKind): boolean {
  return kind === "poll" ? capabilities?.checkedTextPoll === true : capabilities?.checkedEvent === true;
}

export type PollDraft = { kind: "poll"; name: string; values: string[]; multiple: boolean; allowAddOption: boolean };
export type EventDraft = { kind: "event"; name: string; start: string; end: string; description: string };
export type StructuredDraft = PollDraft | EventDraft;

export function initialStructuredDraft(kind: PublicationKind): StructuredDraft {
  return kind === "poll"
    ? { kind, name: "", values: ["", ""], multiple: false, allowAddOption: false }
    : { kind, name: "", start: "", end: "", description: "" };
}

export type VerifiedPublicationTarget = Readonly<{
  instanceId: string;
  instanceName: string;
  remoteJid: string;
  chatId: string;
  displayName: string | null;
  capabilities: PublicationCapabilities;
}>;

export type PollPublication = Readonly<{
  number: string;
  name: string;
  values: readonly string[];
  selectableCount: number;
  allowAddOption?: true;
}>;
export type EventPublication = Readonly<{
  number: string;
  name: string;
  startDate: string;
  endDate?: string;
  description?: string;
}>;
type ReviewBase = { target: VerifiedPublicationTarget; view: StructuredMessageView };
export type PublicationReview =
  | Readonly<ReviewBase & { kind: "poll"; request: PollPublication }>
  | Readonly<ReviewBase & { kind: "event"; request: EventPublication; zone: string; offsets: readonly string[] }>;

export type DraftIssue = "unsupported" | "poll-name" | "poll-options" | "poll-duplicate" | "event-name" |
  "event-start" | "event-end" | "event-description" | "time-zone";

function exactText(value: string, maximum: number, multiline = false, allowEmpty = false): boolean {
  if (typeof value !== "string" || value.length > maximum || (!allowEmpty && !value.trim())) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if ((code < 32 && !(multiline && (code === 9 || code === 10))) || code === 127) return false;
    // The checked publication lane cannot silently replace an unpaired UTF-16
    // surrogate with another native UTF-8 character.
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

/** A friendly label is review evidence only if it is bounded, nonblank and well-formed. */
export function publicationDisplayName(value: unknown): string | null {
  return typeof value === "string" && exactText(value, 100) ? value : null;
}

export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

type LocalInstant = { milliseconds: number; iso: string; offset: string };

/** Interpret a local wall time only in the actual device zone. Enumerating
 * legal RFC3339 minute offsets detects both a skipped DST time and a repeated
 * ambiguous time without JavaScript's silent earlier-time/rollover choice. */
export function resolveDeviceEventTime(value: string, zone: string): LocalInstant | null {
  if (!zone || deviceTimeZone() !== zone || value !== value.trim() || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const hour = Number(value.slice(11, 13));
  const minute = Number(value.slice(14, 16));
  const second = value.length === 19 ? Number(value.slice(17, 19)) : 0;
  if (year < 1970 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
      hour > 23 || minute > 59 || second > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  let result: LocalInstant | null = null;
  for (let offset = -840; offset <= 840; offset += 1) {
    const date = new Date(wall - offset * 60000);
    if (date.getTimezoneOffset() !== -offset || date.getFullYear() !== year || date.getMonth() !== month - 1 ||
        date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute || date.getSeconds() !== second) continue;
    if (result !== null) return null; // More than one exact instant: ask for an unambiguous time.
    const ms = date.getTime();
    if (!Number.isSafeInteger(ms) || ms < 0 || date.getUTCFullYear() > 9999) return null;
    const magnitude = Math.abs(offset);
    const prefix = offset < 0 ? "-" : "+";
    result = {
      milliseconds: ms,
      iso: date.toISOString(),
      offset: `UTC${prefix}${String(Math.floor(magnitude / 60)).padStart(2, "0")}:${String(magnitude % 60).padStart(2, "0")}`,
    };
  }
  return result;
}

export function preparePublicationReview(draft: StructuredDraft, target: VerifiedPublicationTarget):
  { review: PublicationReview } | { issue: DraftIssue } {
  if (!isCanonicalPublicationTarget(target.remoteJid) || !supportsPublication(target.capabilities, draft.kind))
    return { issue: "unsupported" };
  if (draft.kind === "poll") {
    if (!exactText(draft.name, 255, true)) return { issue: "poll-name" };
    if (draft.values.length < 2 || draft.values.length > 10 || draft.values.some((option) => !exactText(option, 100)))
      return { issue: "poll-options" };
    if (new Set(draft.values.map((option) => option.trim())).size !== draft.values.length) return { issue: "poll-duplicate" };
    if (draft.allowAddOption && !target.capabilities.pollAddOption) return { issue: "unsupported" };
    const selectableCount = draft.multiple ? 0 : 1;
    const request: PollPublication = Object.freeze({
      number: target.remoteJid, name: draft.name, values: Object.freeze([...draft.values]), selectableCount,
      ...(draft.allowAddOption ? { allowAddOption: true as const } : {}),
    });
    return { review: Object.freeze({
      kind: "poll" as const, target, request,
      view: { kind: "poll" as const, name: request.name, options: [...request.values], selectableCount },
    }) };
  }

  if (!exactText(draft.name, 100)) return { issue: "event-name" };
  if (!exactText(draft.description, 2048, true, true)) return { issue: "event-description" };
  const zone = deviceTimeZone();
  if (!zone) return { issue: "time-zone" };
  const start = resolveDeviceEventTime(draft.start, zone);
  if (!start) return { issue: "event-start" };
  const end = draft.end ? resolveDeviceEventTime(draft.end, zone) : null;
  if (draft.end && (!end || end.milliseconds < start.milliseconds)) return { issue: "event-end" };
  const request: EventPublication = Object.freeze({
    number: target.remoteJid, name: draft.name, startDate: start.iso,
    ...(end ? { endDate: end.iso } : {}),
    ...(draft.description.trim() ? { description: draft.description } : {}),
  });
  return { review: Object.freeze({
    kind: "event" as const, target, request, zone, offsets: Object.freeze(end ? [start.offset, end.offset] : [start.offset]),
    view: { kind: "event" as const, name: request.name, description: request.description ?? null, startMs: start.milliseconds,
      endMs: end?.milliseconds ?? null, cancelled: false },
  }) };
}

export type RejectionReason = "scope" | "not-ready" | "unsupported" | "invalid" | "recipient" | "group" | "safety";
export type PublicationOutcome =
  | { kind: "accepted"; messageId: string }
  | { kind: "rejected"; reason: RejectionReason; waitSeconds?: number }
  | { kind: "uncertain"; reason: "unknown" | "acknowledgement" | "accepted-processing" };

// Existing hard outbound safety codes used by the campaign reply guard.
// This lane never borrows a campaign's manual-reply exception.
const knownSafetyCodes = new Set([
  "concurrency_limit", "instance_rate_limit", "instance_hourly_limit", "instance_daily_limit",
  "recipient_rate_limit", "recipient_daily_limit", "minimum_interval", "duplicate_message",
  "outreach_recipient_limit", "failure_circuit_open", "quiet_hours", "recipient_suppressed",
  "recipient_not_allowed", "sender_protection_hold", "campaign_number_not_ready", "campaign_safety_disabled",
]);

function observedIdentifier(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 256 || !value.trim()) return false;
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  return true;
}

function acceptedKey(value: unknown, recipient: string): string | null {
  const item = record(value);
  if (!item || !exactKeys(item, ["key", "accepted", "deliveryVerified"]) ||
      item.accepted !== true || item.deliveryVerified !== false) return null;
  const key = record(item.key);
  const known = ["id", "remoteJid", "fromMe", "participant", "remoteJidAlt", "participantAlt", "addressingMode", "device"];
  if (!key || Object.keys(key).some((field) => !known.includes(field)) || !observedIdentifier(key.id) ||
      key.remoteJid !== recipient || key.fromMe !== true || key.id.length > 100 || /\s/.test(key.id)) return null;
  for (const field of ["participant", "remoteJidAlt", "participantAlt"]) {
    if (Object.prototype.hasOwnProperty.call(key, field) && !observedIdentifier(key[field])) return null;
  }
  if (Object.prototype.hasOwnProperty.call(key, "addressingMode") && key.addressingMode !== "pn" && key.addressingMode !== "lid") return null;
  if (Object.prototype.hasOwnProperty.call(key, "device") &&
      (typeof key.device !== "number" || !Number.isSafeInteger(key.device) || key.device < 0)) return null;
  return key.id;
}

function canonicalErrorDetail(status: number, value: unknown): unknown {
  const body = record(value);
  const expectedError = status === 400 ? "Bad Request" : status === 429 ? "Too Many Requests" : null;
  if (!expectedError || !body || !exactKeys(body, ["status", "error", "response"]) ||
      body.status !== status || body.error !== expectedError) return undefined;
  const response = record(body.response);
  if (!response || !exactKeys(response, ["message"]) || !Array.isArray(response.message) ||
      response.message.length !== 1 || Object.keys(response.message).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(response.message, "0")) return undefined;
  return response.message[0];
}

export function classifyPublicationResponse(status: number, value: unknown, review: PublicationReview): PublicationOutcome {
  if (status === 201) {
    const messageId = acceptedKey(value, review.target.remoteJid);
    return messageId ? { kind: "accepted", messageId } : { kind: "uncertain", reason: "acknowledgement" };
  }

  // Match only the actual exception envelope (src/main.ts + 400/429
  // exceptions). A status, code, arbitrary message or partial/foreign response
  // is never positive evidence that transport did not happen.
  const detail = canonicalErrorDetail(status, value);
  if (status === 400) {
    if (typeof detail === "string") {
      const invalid = review.kind === "poll"
        ? ["Invalid typed poll request", "Invalid checked text poll. Use the documented ordinary recipient and poll fields."]
        : ["Invalid typed event request", "Invalid typed event. Use a canonical ordinary recipient and explicit-zone dates."];
      const unsupported = review.kind === "poll"
        ? ["Checked text polls require a WhatsApp Baileys instance", "Native checked text poll requires the reviewed Baileys version"]
        : ["Typed events require a WhatsApp Baileys instance", "Native event requires the reviewed Baileys version"];
      if (invalid.includes(detail)) return { kind: "rejected", reason: "invalid" };
      if (unsupported.includes(detail)) return { kind: "rejected", reason: "unsupported" };
    }
    const fields = record(detail);
    if (fields && exactKeys(fields, ["code", "message", "retryable"]) && fields.retryable === false) {
      if (fields.message === "The exact selected recipient or ordinary group membership could not be verified. No message was sent.") {
        if (fields.code === "typed_recipient_unverified") return { kind: "rejected", reason: "recipient" };
        if (fields.code === "typed_group_unverified") return { kind: "rejected", reason: "group" };
      }
      if (fields.code === "baileys_connection_unavailable" &&
          fields.message === "The current connection is not eligible for native publication. No message was sent.")
        return { kind: "rejected", reason: "not-ready" };
      if (fields.code === "delivery_unknown" &&
          fields.message === "WhatsApp send deadline expired; delivery is unknown. Do not retry automatically.")
        return { kind: "uncertain", reason: "acknowledgement" };
      if (fields.code === "post_acceptance_failed" && typeof fields.message === "string" && [
        "Native publication returned without a verifiable selected result. Reconcile before any retry.",
        "A matching accepted message key could not be verified. Do not retry automatically.",
      ].includes(fields.message)) return { kind: "uncertain", reason: "accepted-processing" };
    }
  }

  if (status === 429) {
    const fields = record(detail);
    if (fields && typeof fields.code === "string" && knownSafetyCodes.has(fields.code)) {
      const hasWait = Object.prototype.hasOwnProperty.call(fields, "retryAfterSeconds");
      const wait = fields.retryAfterSeconds;
      const shape = exactKeys(fields, hasWait ? ["code", "message", "retryAfterSeconds"] : ["code", "message"]);
      const boundedWait = !hasWait || (typeof wait === "number" && Number.isSafeInteger(wait) && wait >= 0 && wait <= 604800);
      const policyBlocked = fields.message === "Outbound message blocked by the instance automation safety policy.";
      const nativeBusy = fields.code === "concurrency_limit" && fields.message === "An earlier WhatsApp send is still in flight" && wait === 1;
      if (shape && boundedWait && (policyBlocked || nativeBusy)) return {
        kind: "rejected", reason: "safety",
        ...(typeof wait === "number" && wait > 0 ? { waitSeconds: wait } : {}),
      };
    }
  }
  return { kind: "uncertain", reason: "unknown" };
}

export type PublicationHold = Readonly<{ review: PublicationReview; state: "sending" | "uncertain" }>;
export type PublicationAttempt = Readonly<{ key: string; review: PublicationReview }>;

/** In-memory physical and unresolved fence. No eviction of unresolved sends,
 * no persistence, and no UI shortcut that can turn unknown into not-sent. */
export function createPublicationLatch() {
  let snapshot = new Map<string, PublicationHold>();
  const attempts = new Map<string, PublicationAttempt>();
  const claimed = new WeakSet<PublicationAttempt>();
  // Even after a fast terminal result, a stale click cannot reuse the same
  // reviewed object. A documented rejection requires a new explicit review.
  const consumedReviews = new WeakSet<PublicationReview>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const getSnapshot = (): ReadonlyMap<string, PublicationHold> => snapshot;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  return {
    getSnapshot,
    subscribe,
    begin(key: string, review: PublicationReview): PublicationAttempt | null {
      if (!key || snapshot.has(key) || snapshot.size >= 128 || consumedReviews.has(review)) return null;
      consumedReviews.add(review);
      const attempt = Object.freeze({ key, review });
      attempts.set(key, attempt);
      snapshot = new Map(snapshot).set(key, Object.freeze({ state: "sending" as const, review }));
      notify();
      return attempt;
    },
    claim(attempt: PublicationAttempt): boolean {
      if (attempts.get(attempt.key) !== attempt || claimed.has(attempt)) return false;
      claimed.add(attempt);
      return true;
    },
    finish(attempt: PublicationAttempt, outcome: PublicationOutcome): void {
      if (attempts.get(attempt.key) !== attempt) return;
      attempts.delete(attempt.key);
      snapshot = new Map(snapshot);
      if (outcome.kind === "uncertain") snapshot.set(attempt.key, Object.freeze({ state: "uncertain" as const, review: attempt.review }));
      else snapshot.delete(attempt.key);
      notify();
    },
  };
}

export type PublicationLatch = ReturnType<typeof createPublicationLatch>;

import { eventDescriptor, eventPayload, selectionIssue, type SelectionIssue, type Subscription } from "./event-catalog";

export type EventIntegration = "webhook" | "websocket" | "rabbitmq" | "sqs";
export type WebhookDraft = Subscription & {
  sourceIndex: number | null;
  name: string;
  url: string;
  base64: boolean;
  byEvents: boolean;
};
export type PublicWebhook = WebhookDraft & { headersPreservable: boolean; hasHeaders: boolean; storedNameNeedsResolution: boolean };
export type PublicEventSettings =
  | { kind: "single"; subscription: Subscription; exists: boolean }
  | { kind: "webhook"; destinations: PublicWebhook[] };

type Headers = Record<string, string>;
type StoredSingle = { kind: "single"; subscription: Subscription; rowId: string | null };
type StoredWebhook = {
  draft: WebhookDraft;
  rowId: string;
  namePresent: boolean;
  // Private baseline only: not part of a React Query response, display,
  // persistent browser store, or diagnostic.
  headers: Headers | null;
  headersPreservable: boolean;
};
export type StoredEventSettings = StoredSingle | { kind: "webhook"; destinations: StoredWebhook[]; legacyMirror?: StoredWebhook | null };
export type EventSettingsDraft =
  | { kind: "single"; subscription: Subscription; clearConfirmed: boolean; reviewedEvents: string[] }
  | { kind: "webhook"; destinations: { draft: WebhookDraft; clearConfirmed: boolean; reviewedEvents: string[]; destinationReviewed: boolean }[] };
type WebhookWire = Subscription & { name?: string; url: string; base64: boolean; byEvents: boolean; headers?: Headers };
export type EventSaveIssue = SelectionIssue | "headerUnavailable" | "headerTargetWarning" | "destinationSensitive" | "destinationReviewWarning" | "mirrorUnavailable" | "invalidDestination" | "noDestination" | "unavailable";
type EventSavePlan =
  | { issue: EventSaveIssue }
  | { issue: null; body: Record<string, unknown>; expected: StoredEventSettings };

const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
const copySubscription = (value: Subscription): Subscription => ({ enabled: value.enabled, events: [...value.events] });
const blankSubscription = (): Subscription => ({ enabled: false, events: [] });

function subscription(value: Record<string, unknown>): Subscription | null {
  if (typeof value.enabled !== "boolean" || !Array.isArray(value.events) || !value.events.every((event) => typeof event === "string")) return null;
  // Unknown strings stay intact until the operator explicitly removes them.
  return { enabled: value.enabled, events: [...value.events] };
}

function opaqueHeaders(value: Record<string, unknown>): Pick<StoredWebhook, "headers" | "headersPreservable"> {
  if (!own(value, "headers")) return { headers: null, headersPreservable: false };
  if (value.headers === null) return { headers: null, headersPreservable: true };
  const headers = record(value.headers);
  if (!headers) return { headers: null, headersPreservable: false };
  const entries = Object.entries(headers);
  // Only the actual API's string-valued header object can be round-tripped.
  // Never synthesize an omitted, redacted, or unsupported configuration.
  if (!entries.every(([key, item]) => typeof item === "string" &&
      /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) && key.trim() === key && !["__proto__", "prototype", "constructor"].includes(key))) {
    return { headers: null, headersPreservable: false };
  }
  return { headers: Object.fromEntries(entries) as Headers, headersPreservable: true };
}

export function parseEventSettings(kind: EventIntegration, currentInstanceId: string, value: unknown): StoredEventSettings | null {
  if (!currentInstanceId) return null;
  if (kind !== "webhook") {
    if (value === null) return { kind: "single", subscription: blankSubscription(), rowId: null };
    const row = record(value);
    const parsed = row && subscription(row);
    return row && parsed && row.instanceId === currentInstanceId && typeof row.id === "string" && row.id
      ? { kind: "single", subscription: parsed, rowId: row.id } : null;
  }
  if (!Array.isArray(value)) return null;
  const destinations: StoredWebhook[] = [];
  const rowIds = new Set<string>();
  for (const [sourceIndex, raw] of value.entries()) {
    const row = record(raw);
    const parsed = row && subscription(row);
    if (!row || !parsed || row.instanceId !== currentInstanceId || typeof row.id !== "string" || !row.id ||
        rowIds.has(row.id) || typeof row.url !== "string" ||
        typeof row.webhookBase64 !== "boolean" || typeof row.webhookByEvents !== "boolean" ||
        (row.name !== undefined && row.name !== null && typeof row.name !== "string")) return null;
    rowIds.add(row.id);
    destinations.push({
      draft: {
        ...parsed, sourceIndex, name: typeof row.name === "string" ? row.name : "",
        url: row.url, base64: row.webhookBase64, byEvents: row.webhookByEvents,
      },
      rowId: row.id, namePresent: typeof row.name === "string",
      ...opaqueHeaders(row),
    });
  }
  return { kind: "webhook", destinations };
}

// The existing set-many route also updates a legacy first-destination
// mirror. Read its actual state separately; omission is not proof of no row.
export function withLegacyWebhookMirror(value: StoredEventSettings, instanceId: string, raw: unknown): StoredEventSettings {
  if (value.kind !== "webhook") return value;
  if (raw === null) return { ...value, legacyMirror: null };
  const parsed = parseEventSettings("webhook", instanceId, [raw]);
  return parsed?.kind === "webhook" && parsed.destinations.length === 1
    ? { ...value, legacyMirror: parsed.destinations[0] } : { ...value, legacyMirror: undefined };
}

export function changedWebhookTarget(current: WebhookDraft, original: WebhookDraft): boolean {
  return current.url !== original.url || current.byEvents !== original.byEvents;
}
function expandsWebhookData(current: WebhookDraft, original: WebhookDraft): boolean {
  return current.base64 && !original.base64;
}
export function destinationReviewRequired(current: WebhookDraft, original?: WebhookDraft | null): boolean {
  return current.enabled && (!original || !original.enabled || changedWebhookTarget(current, original) || expandsWebhookData(current, original));
}

export function publicEventSettings(value: StoredEventSettings): PublicEventSettings {
  if (value.kind === "single") return { kind: "single", subscription: copySubscription(value.subscription), exists: value.rowId !== null };
  return {
    kind: "webhook",
    destinations: value.destinations.map((row) => ({
      ...row.draft, events: [...row.draft.events], headersPreservable: row.headersPreservable,
      hasHeaders: row.headers !== null && Object.keys(row.headers).length > 0,
      storedNameNeedsResolution: row.namePresent && (!row.draft.name || row.draft.name !== row.draft.name.trim()),
    })),
  };
}

export function newWebhookDraft(): WebhookDraft {
  return { ...blankSubscription(), sourceIndex: null, name: "", url: "", base64: false, byEvents: false };
}

function validDestination(draft: WebhookDraft): boolean {
  if (draft.name !== draft.name.trim() || draft.name.length > 100 || draft.url.length > 500 || draft.url !== draft.url.trim()) return false;
  try {
    const url = new URL(draft.url);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function planEventSave(kind: EventIntegration, original: StoredEventSettings, draft: EventSettingsDraft): EventSavePlan {
  if (kind !== "webhook" && original.kind === "single" && draft.kind === "single") {
    const issue = selectionIssue(draft.subscription, original.subscription, draft.clearConfirmed, draft.reviewedEvents);
    if (issue) return { issue };
    const body = eventPayload(draft.subscription, original.subscription, draft.clearConfirmed, draft.reviewedEvents);
    return body ? { issue: null, body: { [kind]: body }, expected: { kind: "single", subscription: body, rowId: original.rowId } } : { issue: "unavailable" };
  }
  if (kind !== "webhook" || original.kind !== "webhook" || draft.kind !== "webhook") return { issue: "unavailable" };
  if (!draft.destinations.length) return { issue: "noDestination" };
  // Unknown metadata must not be erased through the whole-list replacement,
  // even when an existing row is absent from the draft.
  if (original.destinations.some((row) => !row.headersPreservable)) return { issue: "headerUnavailable" };
  const used = new Set<number>();
  const webhooks: WebhookWire[] = [];
  const expected: StoredWebhook[] = [];
  for (const [index, item] of draft.destinations.entries()) {
    const current = item.draft;
    const source = current.sourceIndex;
    const previous = source === null ? null : original.destinations[source];
    if (source !== null) {
      if (!Number.isInteger(source) || source < 0 || !previous || used.has(source)) return { issue: "unavailable" };
      used.add(source);
    }
    const before = previous?.draft ?? blankSubscription();
    const issue = selectionIssue(current, before, item.clearConfirmed, item.reviewedEvents);
    if (issue) return { issue };
    const selected = eventPayload(current, before, item.clearConfirmed, item.reviewedEvents);
    if (!selected || !validDestination(current) || (previous?.namePresent && !previous.draft.name && !current.name)) return { issue: "invalidDestination" };
    const headers = previous?.headers ?? null;
    if (previous && changedWebhookTarget(current, previous.draft) && headers !== null && Object.keys(headers).length > 0) {
      return { issue: "headerTargetWarning" };
    }
    // A previous choice authorized only that destination and data scope. A
    // retained sensitive subscription must not silently move to a new URL,
    // a per-event path, or a wider media representation. Save its removal
    // first or deliberately configure a new destination.
    if (previous && current.enabled && (changedWebhookTarget(current, previous.draft) || expandsWebhookData(current, previous.draft)) &&
        current.events.some((event) => previous.draft.events.includes(event) && eventDescriptor(event)?.tier !== "routine")) {
      return { issue: "destinationSensitive" };
    }
    if (destinationReviewRequired(current, previous?.draft) && !item.destinationReviewed) return { issue: "destinationReviewWarning" };
    const payload: WebhookWire = {
      ...selected, ...(current.name ? { name: current.name } : {}),
      url: current.url, base64: current.base64, byEvents: current.byEvents,
      ...(headers === null ? {} : { headers: { ...headers } }),
    };
    webhooks.push(payload);
    expected.push({
      draft: { ...current, ...selected, sourceIndex: index }, rowId: previous?.rowId ?? "",
      namePresent: !!current.name, headers, headersPreservable: true,
    });
  }
  const mirror = original.legacyMirror;
  const priorFirst = original.destinations[0];
  const nextFirst = expected[0];
  // The exact legacy mirror may contain older opaque headers. Without the
  // actual target read, even an apparently unchanged first endpoint could
  // retarget the legacy row on set-many. Never perform that reconciliation
  // implicitly. A verified absent mirror can be created normally.
  if (mirror === undefined || (mirror !== null && (!priorFirst || changedWebhookTarget(priorFirst.draft, mirror.draft)))) {
    return { issue: "mirrorUnavailable" };
  }
  if (mirror !== null) {
    const firstChanged = draft.destinations[0].draft.sourceIndex !== 0 || changedWebhookTarget(nextFirst.draft, mirror.draft);
    if (firstChanged && (!mirror.headersPreservable || (mirror.headers !== null && Object.keys(mirror.headers).length > 0))) {
      return { issue: "mirrorUnavailable" };
    }
    // Prisma update omits undefined headers and thus preserves the old mirror
    // value. A defined different value would overwrite opaque mirror metadata.
    if (nextFirst.headers !== null && (!mirror.headersPreservable || !sameHeaders(mirror.headers, nextFirst.headers))) {
      return { issue: "mirrorUnavailable" };
    }
  }
  // Existing canonical first headers cannot be silently discarded by moving
  // a different first row into a mirror whose header field is not clearable.
  if (priorFirst?.headers !== null && priorFirst?.headers !== undefined && nextFirst.headers === null) {
    return { issue: "headerUnavailable" };
  }
  const expectedMirror: StoredWebhook = {
    draft: { ...nextFirst.draft, name: "", sourceIndex: null }, rowId: mirror?.rowId ?? "", namePresent: false,
    headers: nextFirst.headers ?? mirror?.headers ?? null,
    headersPreservable: nextFirst.headers !== null || mirror === null || mirror.headersPreservable,
  };
  return { issue: null, body: { webhooks }, expected: { kind: "webhook", destinations: expected, legacyMirror: expectedMirror } };
}

function sameHeaders(a: Headers | null, b: Headers | null): boolean {
  if (a === null || b === null) return a === b;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => own(b, key) && a[key] === b[key]);
}
function sameSubscription(a: Subscription, b: Subscription): boolean {
  return a.enabled === b.enabled && a.events.length === b.events.length && a.events.every((event, index) => event === b.events[index]);
}

/** Compare actual readback config; fresh pre-save reads also require the same
 * rows. Set-many intentionally regenerates endpoint IDs after a save. */
export function sameEventSettings(a: StoredEventSettings, b: StoredEventSettings, sameRows: boolean): boolean {
  if (a.kind === "single" && b.kind === "single") {
    return (!sameRows || a.rowId === b.rowId) && sameSubscription(a.subscription, b.subscription);
  }
  if (a.kind !== "webhook" || b.kind !== "webhook" || a.destinations.length !== b.destinations.length) return false;
  const sameRow = (left: StoredWebhook, right: StoredWebhook, allowOpaqueMirror: boolean) =>
    (!sameRows || left.rowId === right.rowId) &&
    sameSubscription(left.draft, right.draft) && left.draft.name === right.draft.name &&
    left.namePresent === right.namePresent && left.draft.url === right.draft.url && left.draft.base64 === right.draft.base64 &&
    left.draft.byEvents === right.draft.byEvents &&
    (left.headersPreservable && right.headersPreservable ? sameHeaders(left.headers, right.headers) :
      allowOpaqueMirror && !left.headersPreservable && !right.headersPreservable);
  if (!a.destinations.every((left, index) => sameRow(left, b.destinations[index], false))) return false;
  const leftMirror = a.legacyMirror;
  const rightMirror = b.legacyMirror;
  return leftMirror && rightMirror ? sameRow(leftMirror, rightMirror, true) : leftMirror === rightMirror;
}

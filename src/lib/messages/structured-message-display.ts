// Read-only projection of the native message body already held by the archive.
// These are the variants used by the fork's poll decoder (including history).
// Never recurse through protobuf wrappers, expose a key, or decode a response.
const pollCreationTypes = [
  "pollCreationMessage",
  "pollCreationMessageV2",
  "pollCreationMessageV3",
  "pollCreationMessageV5",
  "pollCreationMessageV6",
] as const;

export type StructuredMessageView =
  | { kind: "poll"; name: string; options: string[]; selectableCount: number | null }
  | { kind: "event"; name: string; description: string | null; startMs: number; endMs: number | null; cancelled: boolean }
  | { kind: "poll-unavailable" | "event-unavailable" | "poll-response" | "event-response" | "unsupported" };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The HTTP/socket payload is JSON. Read only the explicitly named own data
// properties; no object conversion, arbitrary toString(), or getter evaluation.
function own(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  const property = Object.getOwnPropertyDescriptor(value, key);
  return property && "value" in property ? property.value : undefined;
}

function textField(value: unknown, maxLength: number): string | null {
  return typeof value === "string" && value.length <= maxLength && value.trim().length > 0 ? value : null;
}

function exactEventTimeMs(value: unknown): number | null {
  let seconds: number;
  if (typeof value === "number") {
    seconds = value;
  } else if (typeof value === "string" && value.trim() === value && /^(?:0|[1-9]\d{0,12})$/.test(value)) {
    // A protobuf Long may be serialized as a decimal string.
    seconds = Number(value);
  } else if (record(value)) {
    // Or as the exact Long JSON representation: two signed 32-bit words.
    // Do not guess from only low, accept arbitrary timestamp fields, or infer
    // milliseconds from magnitude. The wire unit of event times is seconds.
    const low = own(value, "low");
    const high = own(value, "high");
    const unsigned = own(value, "unsigned");
    if (typeof low !== "number" || !Number.isInteger(low) || low < -2147483648 || low > 2147483647 ||
        typeof high !== "number" || !Number.isInteger(high) || high < 0 || high > 2147483647 ||
        (unsigned !== undefined && typeof unsigned !== "boolean")) return null;
    seconds = high * 4294967296 + (low < 0 ? low + 4294967296 : low);
  } else {
    return null;
  }

  return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 8640000000000 ? seconds * 1000 : null;
}

function ownBody(payload: unknown, messageType: string): Record<string, unknown> | null {
  if (!record(payload)) return null;
  const body = own(payload, messageType);
  if (!record(body)) return null;

  // Ambiguous structured bodies must not be interpreted by guessing a kind.
  const bodies = [...pollCreationTypes, "eventMessage"].filter((key) => {
    const candidate = own(payload, key);
    return candidate !== null && candidate !== undefined;
  });
  return bodies.length === 1 && bodies[0] === messageType ? body : null;
}

export function projectStructuredMessage(messageType: unknown, payload: unknown): StructuredMessageView {
  if (messageType === "pollUpdateMessage") return { kind: "poll-response" };
  if (messageType === "eventResponseMessage" || messageType === "encEventResponseMessage") return { kind: "event-response" };

  if (typeof messageType === "string" && (pollCreationTypes as readonly string[]).includes(messageType)) {
    const body = ownBody(payload, messageType);
    if (!body) return { kind: "poll-unavailable" };
    const name = textField(own(body, "name"), 255);
    const rawOptions = own(body, "options");
    // Historical native polls may have up to 12 choices. This is display-only;
    // it does not widen the stricter fork send limits.
    if (!name || !Array.isArray(rawOptions) || rawOptions.length < 2 || rawOptions.length > 12) return { kind: "poll-unavailable" };

    const options: string[] = [];
    for (let index = 0; index < rawOptions.length; index += 1) {
      const option = textField(own(own(rawOptions, String(index)), "optionName"), 100);
      if (!option) return { kind: "poll-unavailable" };
      options.push(option);
    }

    const count = own(body, "selectableOptionsCount");
    if (count !== null && count !== undefined && (typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > options.length))
      return { kind: "poll-unavailable" };

    return { kind: "poll", name, options, selectableCount: typeof count === "number" ? count : null };
  }

  if (messageType === "eventMessage") {
    const body = ownBody(payload, messageType);
    if (!body) return { kind: "event-unavailable" };
    const name = textField(own(body, "name"), 100);
    const startMs = exactEventTimeMs(own(body, "startTime"));
    const end = own(body, "endTime");
    const endMs = end === null || end === undefined ? null : exactEventTimeMs(end);
    const description = own(body, "description");
    const cancelled = own(body, "isCanceled");

    if (!name || startMs === null ||
        (end !== null && end !== undefined && (endMs === null || endMs < startMs)) ||
        (description !== null && description !== undefined && (typeof description !== "string" || description.length > 2048)) ||
        (cancelled !== null && cancelled !== undefined && typeof cancelled !== "boolean")) return { kind: "event-unavailable" };

    return {
      kind: "event",
      name,
      description: typeof description === "string" && description.trim() ? description : null,
      startMs,
      endMs,
      cancelled: cancelled === true,
    };
  }

  // Never echo the type identifier or the raw body in an unsupported card.
  return { kind: "unsupported" };
}

// Keep the existing Chat conversation-string compatibility, but never dump a
// parsed unknown JSON object when neither of the recognized text fields exists.
export function projectLegacyConversationText(payload: unknown): string | null {
  const fromRecord = (value: unknown) => {
    const conversation = own(value, "conversation");
    const text = own(value, "text");
    return typeof conversation === "string" && conversation
      ? conversation
      : typeof text === "string" ? text : typeof conversation === "string" ? conversation : null;
  };
  if (typeof payload === "string") {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (typeof parsed === "object" && parsed !== null) return fromRecord(parsed);
    } catch {
      // A malformed archive-looking JSON container is not known text. A lone
      // bracket or an ordinary human prefix such as [Reminder] still is.
      const beginning = payload.trimStart();
      if (/^\{\s*(?:"|[\w$-]+\s*:)/.test(beginning) ||
          /^\[\s*(?:"|(?:(?:\[|\{)\s*)+"|(?:-?\d[\d.eE+-]*|true|false|null)\s*,)/.test(beginning) ||
          ((beginning.startsWith("{") || beginning.startsWith("[")) && /"\s*:/.test(beginning))) return null;
    }
    return payload;
  }
  return record(payload) ? fromRecord(payload) : null;
}

// The older embedded quote preview reads only the known literal conversation
// and its existing native-interactive body path. Unrecognized/partial quotes
// must reach a compact neutral label, not a dereference or recursive parser.
export function projectQuotedMessageText(messageType: unknown, payload: unknown): string | null {
  const conversation = own(payload, "conversation");
  if (messageType === "conversation" && typeof conversation === "string" && conversation) return conversation;
  if (messageType !== "conversation" && messageType !== "viewOnceMessage" && messageType !== "interactiveMessage") return null;
  const interactive = own(own(own(payload, "viewOnceMessage"), "message"), "interactiveMessage");
  const body = own(own(interactive, "body"), "text");
  return typeof body === "string" && body ? body : null;
}

export function structuredMessageCopy(language: unknown) {
  const languageCode = typeof language === "string" ? language.toLowerCase().split(/[-_]/)[0] : "";
  const lang = languageCode === "he" ? "he" : languageCode === "el" ? "el" : "en";
  const locale = lang === "he" ? "he-IL" : lang === "el" ? "el-GR" : "en-US";
  const tr = (en: string, he: string, el: string) => lang === "he" ? he : lang === "el" ? el : en;
  return {
    lang,
    locale,
    dir: lang === "he" ? "rtl" as const : "ltr" as const,
    poll: tr("Poll", "סקר", "Δημοσκόπηση"),
    event: tr("Event", "אירוע", "Εκδήλωση"),
    choices: tr("Choices", "אפשרויות", "Επιλογές"),
    pollUnavailable: tr("Poll details unavailable.", "פרטי הסקר אינם זמינים.", "Οι λεπτομέρειες της δημοσκόπησης δεν είναι διαθέσιμες."),
    eventUnavailable: tr("Event details unavailable.", "פרטי האירוע אינם זמינים.", "Οι λεπτομέρειες της εκδήλωσης δεν είναι διαθέσιμες."),
    pollResponse: tr("Poll response", "תגובה לסקר", "Απάντηση σε δημοσκόπηση"),
    eventResponse: tr("Event response", "תגובה לאירוע", "Απάντηση σε εκδήλωση"),
    responseHidden: tr("Response details are not shown here.", "פרטי התגובה אינם מוצגים כאן.", "Οι λεπτομέρειες της απάντησης δεν εμφανίζονται εδώ."),
    pollReadOnly: tr("Responses are not shown here.", "התשובות אינן מוצגות כאן.", "Οι απαντήσεις δεν εμφανίζονται εδώ."),
    unsupported: tr("Unsupported message", "הודעה שאינה נתמכת", "Μη υποστηριζόμενο μήνυμα"),
    unsupportedDetails: tr("Message details are not available in this view.", "פרטי ההודעה אינם זמינים בתצוגה זו.", "Οι λεπτομέρειες του μηνύματος δεν είναι διαθέσιμες σε αυτήν την προβολή."),
    cancelled: tr("Cancelled", "בוטל", "Ακυρώθηκε"),
    starts: tr("Starts", "התחלה", "Έναρξη"),
    ends: tr("Ends", "סיום", "Λήξη"),
    deviceTime: tr("Times shown in your device time zone.", "השעות מוצגות לפי אזור הזמן של המכשיר שלכם.", "Οι ώρες εμφανίζονται στη ζώνη ώρας της συσκευής σας."),
    selectionLimit: (count: number) => {
      if (count === 0) return tr("Multiple choices allowed", "אפשר לבחור כמה אפשרויות", "Επιτρέπονται πολλαπλές επιλογές");
      if (count === 1) return tr("One choice allowed", "אפשר לבחור אפשרות אחת", "Επιτρέπεται μία επιλογή");
      const formatted = new Intl.NumberFormat(locale).format(count);
      return tr(`Up to ${formatted} choices allowed`, `אפשר לבחור עד ${formatted} אפשרויות`, `Επιτρέπονται έως ${formatted} επιλογές`);
    },
  };
}

export function structuredMessageSummary(messageType: unknown, language: unknown) {
  const copy = structuredMessageCopy(language);
  const label = typeof messageType === "string" && (pollCreationTypes as readonly string[]).includes(messageType)
    ? copy.poll
    : messageType === "eventMessage" ? copy.event
      : messageType === "pollUpdateMessage" ? copy.pollResponse
        : messageType === "eventResponseMessage" || messageType === "encEventResponseMessage" ? copy.eventResponse
          : copy.unsupported;
  return { label, dir: copy.dir, lang: copy.lang };
}

export function formatStructuredEventTime(milliseconds: number, language: unknown, timeZone?: string): string | null {
  if (!Number.isSafeInteger(milliseconds) || milliseconds <= 0 || milliseconds > 8640000000000000) return null;
  try {
    return new Intl.DateTimeFormat(structuredMessageCopy(language).locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: milliseconds % 60000 !== 0 ? "2-digit" : undefined,
      timeZone,
      timeZoneName: "short",
    }).format(milliseconds);
  } catch {
    // No raw timestamp or fabricated current-time fallback.
    return null;
  }
}

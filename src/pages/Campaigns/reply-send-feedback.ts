import { CampaignReplyAcknowledgementError, type CampaignReplyReceipt } from "@/lib/queries/campaigns";

type RejectionReason =
  "invalid" | "campaign-missing" | "conversation-missing" | "original-sender" | "opted-out" | "recipient-unverified" |
  "transport-unavailable" | "sender-unavailable" | "authentication" | "concurrency" |
  "number-minute" | "number-hour" | "number-day" | "recipient-minute" | "recipient-day" |
  "minimum-interval" | "duplicate" | "outreach" | "failure-pause" | "quiet-hours" | "recipient-policy" | "sender-protection" | "number-policy";
type UncertainReason = "already-recorded" | "accepted-processing" | "queued" | "acknowledgement" | "unknown";

export type ReplySendNotice =
  | { kind: "rejected"; reason: RejectionReason; waitSeconds?: number; status?: number; review?: "refreshed" | "refresh-failed" }
  | { kind: "uncertain"; reason: UncertainReason; status?: number; review?: "refreshed" | "refresh-failed"; attemptedDraft?: string }
  | { kind: "recorded"; receipt: CampaignReplyReceipt }
  | { kind: "recorded-refresh"; receipt: CampaignReplyReceipt };

type Translation = (en: string, he: string, el: string) => string;
const safetyReasons: Readonly<Record<string, RejectionReason>> = {
  concurrency_limit: "concurrency",
  instance_rate_limit: "number-minute",
  instance_hourly_limit: "number-hour",
  instance_daily_limit: "number-day",
  recipient_rate_limit: "recipient-minute",
  recipient_daily_limit: "recipient-day",
  minimum_interval: "minimum-interval",
  duplicate_message: "duplicate",
  outreach_recipient_limit: "outreach",
  failure_circuit_open: "failure-pause",
  quiet_hours: "quiet-hours",
  recipient_suppressed: "recipient-policy",
  recipient_not_allowed: "recipient-policy",
  sender_protection_hold: "sender-protection",
  campaign_number_not_ready: "number-policy",
  campaign_safety_disabled: "number-policy",
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The campaign router returns known pre-transport errors directly. Core
// exceptions use response.message (usually an array of details). Never
// render arbitrary backend message, text, stack, recipient or request data.
export function classifyReplySendError(error: unknown): ReplySendNotice {
  if (error instanceof CampaignReplyAcknowledgementError) {
    return { kind: "uncertain", reason: "acknowledgement" };
  }
  const response: Record<string, unknown> = object(error) && object(error.response) ? error.response : {};
  const status = typeof response.status === "number" && Number.isInteger(response.status) &&
    response.status >= 100 && response.status <= 599 ? response.status : undefined;
  const body: Record<string, unknown> = object(response.data) ? response.data : {};
  const core = object(body.response) ? body.response.message : undefined;
  const detail = Array.isArray(core) ? core[0] : core;
  const message = typeof body.message === "string" ? body.message : typeof detail === "string" ? detail : undefined;
  const details = object(detail) ? detail : body;
  const code = typeof details.code === "string" ? details.code : undefined;
  const rejected = (reason: RejectionReason, waitSeconds?: number): ReplySendNotice =>
    ({kind: "rejected", reason, ...(status ? {status} : {}), ...(waitSeconds ? {waitSeconds} : {})});
  const uncertain = (reason: UncertainReason): ReplySendNotice =>
    ({kind: "uncertain", reason, ...(status ? {status} : {})});

  if (status === 400 && (message === "Invalid reply" || code === "campaign_reply_invalid")) return rejected("invalid");
  if (status === 404 && (message === "Campaign not found" || code === "campaign_reply_campaign_not_found")) return rejected("campaign-missing");
  if (status === 404 && (message === "Campaign conversation not found" || code === "campaign_reply_conversation_not_found")) return rejected("conversation-missing");
  if (status === 403 && (message === "Reply must use the original sending number" || code === "campaign_reply_wrong_sender")) return rejected("original-sender");
  if (status === 409 && (message === "Recipient opted out" || code === "campaign_reply_opted_out")) return rejected("opted-out");
  // Only this exact typed pre-provider, pre-queue rejection proves no send.
  // A generic 409 remains uncertain unless another explicit contract applies.
  if (status === 409 && code === "campaign_reply_recipient_unverified") return rejected("recipient-unverified");
  // This conflict is returned only after transport accepted a key; never
  // tell the user to retry because the HTTP status is a conflict.
  if (status === 409 && message === "Reply already recorded") return uncertain("already-recorded");
  if (status === 503 && (message === "Campaign reply transport unavailable" || code === "campaign_reply_transport_unavailable")) return rejected("transport-unavailable");
  if ((status === 500 || status === 503) && (message === "Original campaign sending instance unavailable" || code === "campaign_reply_sender_unavailable")) return rejected("sender-unavailable");
  if (status === 401) return rejected("authentication");
  if (status === 429 && code && Object.prototype.hasOwnProperty.call(safetyReasons, code)) {
    const wait = typeof details.retryAfterSeconds === "number" &&
      Number.isSafeInteger(details.retryAfterSeconds) && details.retryAfterSeconds > 0 &&
      details.retryAfterSeconds <= 604800 ? details.retryAfterSeconds : undefined;
    return rejected(safetyReasons[code], wait);
  }
  if ((status === 400 && code === "post_acceptance_failed") || (status === 409 && code === "campaign_reply_history_unconfirmed")) return uncertain("accepted-processing");
  if (status === 409 && code === "campaign_reply_unexpected_queue") return uncertain("queued");
  if ((status === 400 && code === "delivery_unknown") || (status === 409 && code === "campaign_reply_delivery_unknown") || (status === 500 && message === "Campaign reply acknowledgement missing")) {
    return uncertain("acknowledgement");
  }
  return uncertain("unknown");
}

function rejectionText(reason: RejectionReason, tr: Translation): string {
  switch (reason) {
    case "invalid": return tr("The server rejected the reply as invalid.", "השרת דחה את התשובה כי אינה תקינה.", "Ο διακομιστής απέρριψε την απάντηση ως μη έγκυρη.");
    case "campaign-missing": return tr("The campaign could not be found. Refresh the conversation.", "הקמפיין לא נמצא. רעננו את השיחה.", "Η καμπάνια δεν βρέθηκε. Ανανεώστε τη συνομιλία.");
    case "conversation-missing": return tr("The original campaign conversation could not be found. Refresh it before trying again.", "שיחת הקמפיין המקורית לא נמצאה. רעננו את השיחה לפני ניסיון נוסף.", "Η αρχική συνομιλία της καμπάνιας δεν βρέθηκε. Ανανεώστε τη πριν προσπαθήσετε ξανά.");
    case "original-sender": return tr("The reply must use the original sending number. Refresh the conversation; do not switch senders.", "יש להשיב מהמספר ששלח את ההודעה המקורית. רעננו את השיחה; אין להחליף מספר שולח.", "Η απάντηση πρέπει να σταλεί από τον αρχικό αριθμό αποστολής. Ανανεώστε τη συνομιλία, χωρίς να αλλάξετε αριθμό.");
    case "opted-out": return tr("The recipient opted out. Sending is blocked; do not resend.", "הנמען ביקש הסרה. השליחה חסומה; אין לנסות לשלוח שוב.", "Ο παραλήπτης ζήτησε εξαίρεση. Η αποστολή έχει αποκλειστεί· μην επαναλάβετε την αποστολή.");
    case "recipient-unverified": return tr("The server could not safely verify the original recipient. This reply was not sent. Refresh the conversation and verify the original recipient before trying again; do not switch recipient or sender.", "השרת לא הצליח לאמת בבטחה את הנמען המקורי. התשובה לא נשלחה. רעננו את השיחה ואמתו את הנמען המקורי לפני ניסיון נוסף; אין להחליף נמען או מספר שולח.", "Ο διακομιστής δεν μπόρεσε να επαληθεύσει με ασφάλεια τον αρχικό παραλήπτη. Αυτή η απάντηση δεν στάλθηκε. Ανανεώστε τη συνομιλία και επαληθεύστε τον αρχικό παραλήπτη πριν προσπαθήσετε ξανά· μην αλλάξετε παραλήπτη ή αποστολέα.");
    case "transport-unavailable": return tr("The original sender’s campaign reply service is unavailable. Check the API connection and sender integration before retrying.", "שירות התשובות של המספר השולח המקורי אינו זמין. בדקו את החיבור ל־API ואת החיבור של המספר לפני ניסיון נוסף.", "Η υπηρεσία απαντήσεων καμπάνιας του αρχικού αριθμού δεν είναι διαθέσιμη. Ελέγξτε τη σύνδεση API και τη διασύνδεση του αριθμού πριν προσπαθήσετε ξανά.");
    case "sender-unavailable": return tr("The original sending number is not connected or available. Check that number before trying again.", "המספר השולח המקורי אינו מחובר או אינו זמין. בדקו אותו לפני ניסיון נוסף.", "Ο αρχικός αριθμός αποστολής δεν είναι συνδεδεμένος ή διαθέσιμος. Ελέγξτε τον αριθμό πριν προσπαθήσετε ξανά.");
    case "authentication": return tr("The current API authentication was rejected. Check your connection and permissions.", "ההזדהות הנוכחית ל־API נדחתה. בדקו את החיבור וההרשאות.", "Ο τρέχων έλεγχος ταυτότητας API απορρίφθηκε. Ελέγξτε τη σύνδεση και τις άδειές σας.");
    case "concurrency": return tr("The sending number is busy with another message.", "המספר השולח עסוק בשליחת הודעה אחרת.", "Ο αριθμός αποστολής είναι απασχολημένος με άλλο μήνυμα.");
    case "number-minute": return tr("The sending number reached its per-minute message limit.", "המספר השולח הגיע למכסת ההודעות לדקה.", "Ο αριθμός αποστολής έφτασε το όριο μηνυμάτων ανά λεπτό.");
    case "number-hour": return tr("The sending number reached its hourly message limit.", "המספר השולח הגיע למכסת ההודעות לשעה.", "Ο αριθμός αποστολής έφτασε το ωριαίο όριο μηνυμάτων.");
    case "number-day": return tr("The sending number reached its daily message limit.", "המספר השולח הגיע למכסת ההודעות היומית.", "Ο αριθμός αποστολής έφτασε το ημερήσιο όριο μηνυμάτων.");
    case "recipient-minute": return tr("The recipient reached the per-minute message limit.", "הנמען הגיע למכסת ההודעות לדקה.", "Ο παραλήπτης έφτασε το όριο μηνυμάτων ανά λεπτό.");
    case "recipient-day": return tr("The recipient reached the daily message limit.", "הנמען הגיע למכסת ההודעות היומית.", "Ο παραλήπτης έφτασε το ημερήσιο όριο μηνυμάτων.");
    case "minimum-interval": return tr("The minimum interval between messages to this recipient has not elapsed.", "פרק הזמן המזערי בין הודעות לאותו נמען עדיין לא חלף.", "Δεν έχει παρέλθει το ελάχιστο διάστημα μεταξύ μηνυμάτων προς τον ίδιο παραλήπτη.");
    case "duplicate": return tr("The safety policy blocked a duplicate or similar message. Check the conversation before sending again.", "מדיניות הבטיחות חסמה הודעה כפולה או דומה. בדקו את השיחה לפני שליחה נוספת.", "Η πολιτική ασφαλείας απέκλεισε διπλότυπο ή παρόμοιο μήνυμα. Ελέγξτε τη συνομιλία πριν στείλετε ξανά.");
    case "outreach": return tr("The sending number reached its daily limit for new or dormant recipients.", "המספר השולח הגיע למכסה היומית לנמענים חדשים או לא פעילים.", "Ο αριθμός αποστολής έφτασε το ημερήσιο όριο νέων ή ανενεργών παραληπτών.");
    case "failure-pause": return tr("Sending is temporarily paused after recent failures.", "השליחה מושהית זמנית בעקבות כשלים אחרונים.", "Η αποστολή έχει τεθεί προσωρινά σε παύση μετά από πρόσφατες αποτυχίες.");
    case "quiet-hours": return tr("Sending is blocked during the number’s configured quiet hours.", "השליחה חסומה בשעות השקט שהוגדרו למספר.", "Η αποστολή έχει αποκλειστεί κατά τις καθορισμένες ώρες ησυχίας του αριθμού.");
    case "sender-protection": return tr("The server blocked this reply under sender protection. A campaign pause is not by itself a block on an authorized reply; review the actual conversation and protection evidence. Do not bypass the block.", "השרת חסם את התשובה לפי הגנת המספר. השהיית קמפיין אינה כשלעצמה חסימה של תשובה מורשית; בדקו את השיחה ואת ראיות ההגנה בפועל. אין לעקוף את החסימה.", "Ο διακομιστής απέκλεισε αυτή την απάντηση βάσει της προστασίας του αριθμού. Η παύση καμπάνιας δεν αποκλείει από μόνη της μια εξουσιοδοτημένη απάντηση· ελέγξτε τη συνομιλία και τα πραγματικά στοιχεία προστασίας. Μην παρακάμπτετε τον αποκλεισμό.");
    case "number-policy": return tr("The sending number does not currently meet the required safety policy. Check its readiness; do not bypass the block.", "המספר השולח אינו עומד כעת בדרישות מדיניות הבטיחות. בדקו את מוכנותו; אין לעקוף את החסימה.", "Ο αριθμός αποστολής δεν πληροί αυτή τη στιγμή την απαιτούμενη πολιτική ασφαλείας. Ελέγξτε την ετοιμότητά του· μην παρακάμψετε τον αποκλεισμό.");
    case "recipient-policy": return tr("The recipient is blocked by the number’s safety policy. Check the current authorization; do not bypass the block.", "הנמען חסום לפי מדיניות הבטיחות של המספר. בדקו את ההרשאה; אין לעקוף את החסימה.", "Ο παραλήπτης έχει αποκλειστεί από την πολιτική ασφαλείας του αριθμού. Ελέγξτε την άδεια· μην παρακάμψετε τον αποκλεισμό.");
  }
}

export function isKnownAcceptedReply(notice:ReplySendNotice|undefined):boolean {
  return notice?.kind==="uncertain"&&(notice.reason==="accepted-processing"||notice.reason==="already-recorded");
}

export function replySendNoticeCopy(notice: ReplySendNotice, tr: Translation, number: (value: number) => string) {
  if (notice.kind === "recorded") {
    return {title: tr("Reply recorded by the server.", "התשובה נרשמה בשרת.", "Η απάντηση καταγράφηκε στον διακομιστή."),
      detail: tr("The conversation was refreshed. This is not a delivery confirmation.", "השיחה רועננה. אין בכך אישור מסירה לנמען.", "Η συνομιλία ανανεώθηκε. Αυτό δεν αποτελεί επιβεβαίωση παράδοσης."), wait: ""};
  }
  if (notice.kind === "recorded-refresh") {
    return {title: tr("Reply recorded; conversation not verified", "התשובה נרשמה; השיחה טרם אומתה", "Η απάντηση καταγράφηκε· η συνομιλία δεν επαληθεύτηκε"),
      detail: tr("The server confirmed the reply record, but its appearance in the refreshed conversation could not be verified. Do not send it again. Refresh the conversation.", "השרת אישר את רישום התשובה, אך לא ניתן היה לאמת את הופעתה בשיחה המעודכנת. אין לשלוח אותה שוב. רעננו את השיחה.", "Ο διακομιστής επιβεβαίωσε την εγγραφή της απάντησης, αλλά δεν επαληθεύτηκε η εμφάνισή της στην ανανεωμένη συνομιλία. Μην τη στείλετε ξανά. Ανανεώστε τη συνομιλία."), wait: ""};
  }
  if (notice.kind === "rejected") {
    const wait = notice.waitSeconds ? tr(
      "Server-suggested wait before checking again: at least " + number(notice.waitSeconds) + " seconds.",
      "זמן ההמתנה שהשרת מציע לפני בדיקה נוספת: לפחות " + number(notice.waitSeconds) + " שניות.",
      "Προτεινόμενη αναμονή από τον διακομιστή πριν από νέο έλεγχο: τουλάχιστον " + number(notice.waitSeconds) + " δευτερόλεπτα.",
    ) : "";
    const refreshed=notice.review==="refreshed"?tr("The conversation was refreshed; resolve the reason before a new attempt.","השיחה רועננה; יש לטפל בסיבה לפני ניסיון נוסף.","Η συνομιλία ανανεώθηκε· αντιμετωπίστε την αιτία πριν από νέα προσπάθεια."):notice.review==="refresh-failed"?tr("The conversation could not be refreshed.","לא ניתן לרענן את השיחה.","Δεν ήταν δυνατή η ανανέωση της συνομιλίας."):"";
    return {title: tr("Reply was blocked", "שליחת התשובה נחסמה", "Η αποστολή της απάντησης αποκλείστηκε"),
      detail: rejectionText(notice.reason, tr) + " " + tr("Your draft is kept. No automatic retry.", "הטיוטה נשמרה. לא יתבצע ניסיון חוזר אוטומטי.", "Το πρόχειρό σας διατηρήθηκε. Δεν γίνεται αυτόματη επανάληψη.") + (refreshed?" "+refreshed:""), wait};
  }
  let cause = notice.reason === "already-recorded"
    ? tr("The server reported that the reply was already recorded.", "השרת דיווח שהתשובה כבר נרשמה.", "Ο διακομιστής ανέφερε ότι η απάντηση έχει ήδη καταγραφεί.")
    : notice.reason === "accepted-processing"
      ? tr("WhatsApp accepted the send, but local processing failed.", "WhatsApp קיבל את השליחה אך העיבוד המקומי נכשל.", "Το WhatsApp αποδέχτηκε την αποστολή, αλλά η τοπική επεξεργασία απέτυχε.")
      : notice.reason === "queued"
        ? tr("The server unexpectedly returned a queued reply. Check the sending queue and conversation; do not create a duplicate.", "השרת החזיר תשובה שנכנסה לתור באופן בלתי צפוי. בדקו את תור השליחה והשיחה; אין ליצור כפילות.", "Ο διακομιστής επέστρεψε απροσδόκητα μια απάντηση στην ουρά. Ελέγξτε την ουρά αποστολής και τη συνομιλία· μην δημιουργήσετε διπλότυπο.")
      : notice.reason === "acknowledgement"
        ? tr("A valid reply acknowledgment was not received. The reply may have been queued or sent.", "לא התקבל אישור תקין על התשובה. ייתכן שהיא נכנסה לתור או נשלחה.", "Δεν ελήφθη έγκυρη επιβεβαίωση της απάντησης. Μπορεί να μπήκε στην ουρά ή να στάλθηκε.")
        : tr("The API did not confirm whether the reply was accepted.", "ה־API לא אישר אם התשובה התקבלה.", "Το API δεν επιβεβαίωσε αν η απάντηση έγινε δεκτή.");
  if (notice.status) cause += " (" + tr("HTTP status", "קוד HTTP", "Κωδικός HTTP") + " " + number(notice.status) + ").";
  if(isKnownAcceptedReply(notice)) {
    const review=notice.review==="refreshed"?tr("The conversation was refreshed. Do not retry this accepted reply. Clear the checked draft only to compose a different message.","השיחה רועננה. אין לשלוח שוב תשובה שכבר התקבלה. נקו את הטיוטה שנבדקה רק כדי לכתוב הודעה אחרת.","Η συνομιλία ανανεώθηκε. Μην επαναλάβετε την αποστολή της ήδη αποδεκτής απάντησης. Καθαρίστε το πρόχειρο που ελέγχθηκε μόνο για να γράψετε διαφορετικό μήνυμα."):notice.review==="refresh-failed"?tr("The conversation could not be refreshed. Keep the draft and do not resend this accepted reply.","לא ניתן לרענן את השיחה. השאירו את הטיוטה ואל תשלחו שוב את התשובה שכבר התקבלה.","Δεν ήταν δυνατή η ανανέωση της συνομιλίας. Διατηρήστε το πρόχειρο και μην επαναλάβετε την αποστολή της ήδη αποδεκτής απάντησης."):tr("Refresh the conversation to review the recorded result. Do not send this reply again.","רעננו את השיחה כדי לבדוק את התוצאה שנרשמה. אין לשלוח תשובה זו שוב.","Ανανεώστε τη συνομιλία για να ελέγξετε το καταγεγραμμένο αποτέλεσμα. Μην στείλετε ξανά αυτή την απάντηση.");
    return {title:tr("Reply accepted; history needs review","התשובה התקבלה; יש לבדוק את ההיסטוריה","Η απάντηση έγινε δεκτή· απαιτείται έλεγχος ιστορικού"),detail:cause+" "+review,wait:""};
  }
  const review = notice.review === "refreshed"
    ? tr("The conversation was refreshed, but the send result is still not verified. Only enable another send if you independently verified this reply was not sent.", "השיחה רועננה, אך תוצאת השליחה עדיין לא אומתה. אפשרו ניסיון נוסף רק אם אימתם בנפרד שהתשובה לא נשלחה.", "Η συνομιλία ανανεώθηκε, αλλά το αποτέλεσμα της αποστολής παραμένει μη επαληθευμένο. Επιτρέψτε νέα αποστολή μόνο αν επαληθεύσατε ανεξάρτητα ότι η απάντηση δεν στάλθηκε.")
    : notice.review === "refresh-failed"
      ? tr("The conversation could not be refreshed. Do not send again until the result is verified.", "לא ניתן לרענן את השיחה. אין לשלוח שוב עד לאימות התוצאה.", "Δεν ήταν δυνατή η ανανέωση της συνομιλίας. Μην στείλετε ξανά έως ότου επαληθευτεί το αποτέλεσμα.")
      : tr("Check the conversation and the sending number before any new attempt.", "בדקו את השיחה ואת המספר השולח לפני ניסיון נוסף.", "Ελέγξτε τη συνομιλία και τον αριθμό αποστολής πριν από νέα προσπάθεια.");
  return {title: tr("Reply send result not confirmed", "תוצאת שליחת התשובה לא אומתה", "Το αποτέλεσμα αποστολής δεν επιβεβαιώθηκε"),
    detail: cause + " " + review + " " + tr("Your draft is kept; sending is held to avoid a duplicate.", "הטיוטה נשמרה; השליחה מעוכבת כדי למנוע כפילות.", "Το πρόχειρό σας διατηρήθηκε· η αποστολή έχει ανασταλεί για να αποφευχθεί διπλότυπο."), wait: ""};
}

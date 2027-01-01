// Exact post-create EventController.events / Events enum / AsyncAPI catalog at API
// 6d59d799. This does not admit new producers or the separate instance-create schema.
export type EventLocale = "en" | "he" | "el";
export type EventTier = "routine" | "explicit" | "restricted";
export type EventDescriptor = { id: string; labels: Record<EventLocale, string>; tier: EventTier };
export const EVENT_CATALOG: readonly EventDescriptor[] = Object.freeze([
  { id: "APPLICATION_STARTUP", labels: { en: "Application startup", he: "אתחול היישום", el: "Εκκίνηση εφαρμογής" }, tier: "explicit" },
  { id: "QRCODE_UPDATED", labels: { en: "Login QR / pairing update", he: "עדכון קוד QR / צימוד", el: "Ενημέρωση QR / σύζευξης" }, tier: "restricted" },
  { id: "MESSAGES_SET", labels: { en: "Full message set", he: "מערך הודעות מלא", el: "Πλήρες σύνολο μηνυμάτων" }, tier: "restricted" },
  { id: "MESSAGES_UPSERT", labels: { en: "New or updated messages", he: "הודעות חדשות או מעודכנות", el: "Νέα ή ενημερωμένα μηνύματα" }, tier: "explicit" },
  { id: "MESSAGES_EDITED", labels: { en: "Edited messages", he: "הודעות שנערכו", el: "Επεξεργασμένα μηνύματα" }, tier: "explicit" },
  { id: "MESSAGES_UPDATE", labels: { en: "Message updates", he: "עדכוני הודעות", el: "Ενημερώσεις μηνυμάτων" }, tier: "explicit" },
  { id: "MESSAGES_DELETE", labels: { en: "Deleted messages", he: "הודעות שנמחקו", el: "Διαγραμμένα μηνύματα" }, tier: "explicit" },
  { id: "SEND_MESSAGE", labels: { en: "Sent message", he: "הודעה שנשלחה", el: "Αποστολή μηνύματος" }, tier: "explicit" },
  { id: "SEND_MESSAGE_UPDATE", labels: { en: "Sent message update", he: "עדכון הודעה שנשלחה", el: "Ενημέρωση απεσταλμένου μηνύματος" }, tier: "explicit" },
  { id: "CONTACTS_SET", labels: { en: "Contact set (compatibility)", he: "מערך אנשי קשר (תאימות)", el: "Σύνολο επαφών (συμβατότητα)" }, tier: "restricted" },
  { id: "CONTACTS_UPSERT", labels: { en: "New or updated contacts", he: "אנשי קשר חדשים או מעודכנים", el: "Νέες ή ενημερωμένες επαφές" }, tier: "explicit" },
  { id: "CONTACTS_UPDATE", labels: { en: "Contact updates", he: "עדכוני אנשי קשר", el: "Ενημερώσεις επαφών" }, tier: "explicit" },
  { id: "PRESENCE_UPDATE", labels: { en: "Presence updates", he: "עדכוני זמינות", el: "Ενημερώσεις παρουσίας" }, tier: "explicit" },
  { id: "CHATS_SET", labels: { en: "Full chat set", he: "מערך שיחות מלא", el: "Πλήρες σύνολο συνομιλιών" }, tier: "restricted" },
  { id: "CHATS_UPSERT", labels: { en: "New or updated chats", he: "שיחות חדשות או מעודכנות", el: "Νέες ή ενημερωμένες συνομιλίες" }, tier: "explicit" },
  { id: "CHATS_UPDATE", labels: { en: "Chat updates", he: "עדכוני שיחות", el: "Ενημερώσεις συνομιλιών" }, tier: "explicit" },
  { id: "CHATS_DELETE", labels: { en: "Deleted chats", he: "שיחות שנמחקו", el: "Διαγραμμένες συνομιλίες" }, tier: "explicit" },
  { id: "GROUPS_UPSERT", labels: { en: "New or updated groups", he: "קבוצות חדשות או מעודכנות", el: "Νέες ή ενημερωμένες ομάδες" }, tier: "explicit" },
  { id: "GROUPS_UPDATE", labels: { en: "Group updates", he: "עדכוני קבוצות", el: "Ενημερώσεις ομάδων" }, tier: "explicit" },
  { id: "GROUP_PARTICIPANTS_UPDATE", labels: { en: "Group participant updates", he: "עדכוני משתתפים בקבוצה", el: "Ενημερώσεις μελών ομάδας" }, tier: "explicit" },
  { id: "CONNECTION_UPDATE", labels: { en: "Connection updates", he: "עדכוני חיבור", el: "Ενημερώσεις σύνδεσης" }, tier: "explicit" },
  { id: "LABELS_EDIT", labels: { en: "Label edits", he: "עריכת תוויות", el: "Επεξεργασία ετικετών" }, tier: "explicit" },
  { id: "LABELS_ASSOCIATION", labels: { en: "Label associations", he: "שיוך תוויות", el: "Συσχετίσεις ετικετών" }, tier: "explicit" },
  { id: "CALL", labels: { en: "Call events", he: "אירועי שיחה קולית", el: "Συμβάντα κλήσεων" }, tier: "restricted" },
  { id: "TYPEBOT_START", labels: { en: "Typebot session start", he: "התחלת מושב Typebot", el: "Έναρξη συνεδρίας Typebot" }, tier: "restricted" },
  { id: "TYPEBOT_CHANGE_STATUS", labels: { en: "Typebot status change", he: "שינוי מצב Typebot", el: "Αλλαγή κατάστασης Typebot" }, tier: "restricted" },
  { id: "REMOVE_INSTANCE", labels: { en: "Instance removal", he: "הסרת מופע", el: "Αφαίρεση στιγμιοτύπου" }, tier: "routine" },
  { id: "LOGOUT_INSTANCE", labels: { en: "Instance logout", he: "יציאה ממופע", el: "Αποσύνδεση στιγμιοτύπου" }, tier: "routine" },
  { id: "INSTANCE_CREATE", labels: { en: "Instance creation", he: "יצירת מופע", el: "Δημιουργία στιγμιοτύπου" }, tier: "routine" },
  { id: "INSTANCE_DELETE", labels: { en: "Instance deletion", he: "מחיקת מופע", el: "Διαγραφή στιγμιοτύπου" }, tier: "routine" },
  { id: "STATUS_INSTANCE", labels: { en: "Instance status", he: "מצב מופע", el: "Κατάσταση στιγμιοτύπου" }, tier: "restricted" },
  { id: "CREDS_UPDATE", labels: { en: "Credentials saved (instance notification)", he: "אישור שמירת פרטי התחברות (הודעת מופע)", el: "Αποθήκευση διαπιστευτηρίων (ειδοποίηση στιγμιοτύπου)" }, tier: "explicit" },
  { id: "MESSAGING_HISTORY_SET", labels: { en: "Full messaging history", he: "היסטוריית הודעות מלאה", el: "Πλήρες ιστορικό μηνυμάτων" }, tier: "restricted" },
  { id: "MESSAGING_HISTORY_STATUS", labels: { en: "Messaging history status", he: "מצב היסטוריית הודעות", el: "Κατάσταση ιστορικού μηνυμάτων" }, tier: "explicit" },
  { id: "LID_MAPPING_UPDATE", labels: { en: "Contact identity mapping updates", he: "עדכון מיפוי זהויות אנשי קשר", el: "Ενημερώσεις αντιστοίχισης ταυτοτήτων επαφών" }, tier: "restricted" },
  { id: "MESSAGES_MEDIA_UPDATE", labels: { en: "Media message updates", he: "עדכוני מדיה בהודעות", el: "Ενημερώσεις πολυμέσων μηνυμάτων" }, tier: "restricted" },
  { id: "MESSAGES_REACTION", labels: { en: "Message reactions", he: "תגובות להודעות", el: "Αντιδράσεις σε μηνύματα" }, tier: "explicit" },
  { id: "MESSAGE_RECEIPT_UPDATE", labels: { en: "Message receipt updates", he: "עדכוני אישורי הודעה", el: "Ενημερώσεις αποδείξεων μηνυμάτων" }, tier: "explicit" },
  { id: "GROUP_JOIN_REQUEST", labels: { en: "Group join requests", he: "בקשות הצטרפות לקבוצה", el: "Αιτήματα συμμετοχής σε ομάδα" }, tier: "explicit" },
  { id: "GROUP_MEMBER_TAG_UPDATE", labels: { en: "Group member tag updates", he: "עדכוני תגי חברים בקבוצה", el: "Ενημερώσεις ετικετών μελών ομάδας" }, tier: "explicit" },
  { id: "BLOCKLIST_SET", labels: { en: "Full block list", he: "רשימת חסימות מלאה", el: "Πλήρης λίστα αποκλεισμών" }, tier: "restricted" },
  { id: "BLOCKLIST_UPDATE", labels: { en: "Block list updates", he: "עדכוני רשימת חסימות", el: "Ενημερώσεις λίστας αποκλεισμών" }, tier: "restricted" },
  { id: "NEWSLETTER_REACTION", labels: { en: "Channel reactions", he: "תגובות לערוץ", el: "Αντιδράσεις καναλιού" }, tier: "explicit" },
  { id: "NEWSLETTER_VIEW", labels: { en: "Channel views", he: "צפיות בערוץ", el: "Προβολές καναλιού" }, tier: "explicit" },
  { id: "NEWSLETTER_PARTICIPANTS_UPDATE", labels: { en: "Channel participant updates", he: "עדכוני משתתפים בערוץ", el: "Ενημερώσεις μελών καναλιού" }, tier: "explicit" },
  { id: "NEWSLETTER_SETTINGS_UPDATE", labels: { en: "Channel settings updates", he: "עדכוני הגדרות ערוץ", el: "Ενημερώσεις ρυθμίσεων καναλιού" }, tier: "explicit" },
  { id: "MESSAGE_CAPPING_UPDATE", labels: { en: "Message limit updates", he: "עדכוני מגבלת הודעות", el: "Ενημερώσεις ορίου μηνυμάτων" }, tier: "explicit" },
  { id: "CHATS_LOCK", labels: { en: "Chat lock updates", he: "עדכוני נעילת שיחות", el: "Ενημερώσεις κλειδώματος συνομιλιών" }, tier: "explicit" },
  { id: "SETTINGS_UPDATE", labels: { en: "Native settings updates", he: "עדכוני הגדרות מקוריות", el: "Ενημερώσεις εγγενών ρυθμίσεων" }, tier: "restricted" },
]);
const byId = new Map(EVENT_CATALOG.map((event) => [event.id, event]));
export const GO_WEBHOOK_EVENTS = Object.freeze(["ALL", "MESSAGE", "SEND_MESSAGE", "READ_RECEIPT", "PRESENCE", "HISTORY_SYNC", "CHAT_PRESENCE", "CALL", "CONNECTION", "QRCODE", "LABEL", "CONTACT", "GROUP", "NEWSLETTER"]);

export function eventLocale(language: string): EventLocale {
  const preferred = language.toLowerCase().split(/[-_]/)[0];
  return preferred === "he" || preferred === "el" ? preferred : "en";
}

const messages = {
  en: {
    title: "Event subscriptions",
    routineSelect: "Select routine events",
    routineClear: "Clear routine events",
    routineHint: "Bulk selection affects only routine instance lifecycle notifications. Other selections are preserved. Review the receiving integration: depending on server configuration, delivery envelopes may include the instance API key and other sensitive information.",
    explicit: "Individual review",
    reviewEvent: "Review this event",
    sensitiveWarning: "Review every newly enabled sensitive event individually before saving.",
    restricted: "Restricted selection",
    restrictedHint: "The current producer may include private or unminimized data. New selection is unavailable here.",
    explicitHint: "This event may contain information about messages, people, groups or accounts. Review the receiving integration and its access before selecting.",
    credentialHint: "The data field contains an instance notification, not native credentials. Existing delivery envelopes may still include sensitive information.",
    confirmSensitive: "Select this event? Confirm that the receiving integration is authorized for the information it may contain.",
    knownLegacy: "Stored legacy event",
    hiddenLegacy: "Stored unrecognized event (value hidden)",
    legacyHint: "This ID is not in the current API catalog. It will remain selected until you explicitly remove it from the draft. It cannot be saved unchanged.",
    removeLegacy: "Remove from draft",
    removeLegacyConfirm: "Remove this stored event from the draft? The server is changed only when you save.",
    removeRestricted: "Remove restricted event from draft",
    restrictedRemoval: "This existing selection is preserved. Removal is deliberate and cannot be reselected here.",
    confirmRestricted: "Remove this existing restricted event from the draft? You cannot reselect it here.",
    selected: "Selected",
    allWarning: "Select at least one event. The API interprets an enabled empty list as every event (including sensitive ones).",
    clearWarning: "Disabling this integration clears its event selections on the server.",
    confirmClear: "I understand that saving disabled will clear the selected events.",
    legacyWarning: "Resolve the unrecognized stored event selections before saving.",
    restrictedWarning: "A restricted event cannot be newly enabled here. Preserve the active existing configuration or explicitly remove that event.",
    emptyConfig: "No saved configuration was returned. Nothing has been enabled.",
    loading: "Reading current integration settings…",
    unavailable: "Current settings could not be verified. Saving is unavailable.",
    changed: "Settings changed since this draft was opened. Reload and review the current configuration before saving.",
    unknown: "The save result could not be verified. Reload the current configuration before deciding what to do next. No automatic retry.",
    reload: "Reload current settings",
    reloadConfirm: "Reload current settings and discard unsaved changes?",
    saved: "Event selections saved and verified against current server settings.",
    notSaved: "The draft is not ready to save.",
    headerTargetWarning: "This destination has existing private headers. Its URL or per-event routing cannot be changed here. Configure a separate destination instead.",
    destinationSensitive: "The destination or media scope changed. Existing sensitive subscriptions cannot be transferred. Save their removal first, or configure and review a new destination.",
    destinationReviewWarning: "Review and confirm the receiving destination before enabling this configuration.",
    confirmDestination: "I have verified that this exact destination is authorized to receive the selected events and media setting.",
    mirrorUnavailable: "The legacy first-destination configuration cannot be safely reconciled with this list. Saving is blocked to avoid changing hidden headers or routing.",
    headerUnavailable: "An existing destination has settings that cannot be safely preserved by this editor. Saving that destination list is unavailable.",
    headerPreserved: "Existing destination headers are preserved without displaying their values.",
    invalidDestination: "Check each destination name and HTTP(S) URL. Names are optional and cannot contain leading or trailing spaces.",
    noDestination: "Add at least one destination before saving.",
    removeDestination: "Remove this destination from the draft? Saving will remove it from the server.",
    emptyDestinations: "No saved webhook destinations were returned. Add a destination to begin.",
    nameOptional: "Optional name",
    storedNameWarning: "The stored name cannot be preserved unchanged. Enter a valid name before saving this destination.",
    unnamed: "Unnamed destination",
    disabledClear: "Disabled; selected events will be cleared on save.",
    discarded: "Nothing was saved.",
    compatibilityHint: "Accepted for compatibility; availability depends on the provider. Baileys 7 does not emit this event.",
  },
  he: {
    title: "מינויים לאירועים",
    routineSelect: "בחירת אירועים שגרתיים",
    routineClear: "ניקוי אירועים שגרתיים",
    routineHint: "בחירה מרוכזת משנה רק הודעות שגרתיות על מחזור החיים של המופע. שאר הבחירות נשמרות. בדקו את החיבור המקבל: בהתאם להגדרות השרת, מעטפות משלוח עשויות לכלול את מפתח ה-API של המופע ומידע רגיש נוסף.",
    explicit: "נדרשת בדיקה אישית",
    reviewEvent: "בדיקת האירוע",
    sensitiveWarning: "יש לבדוק בנפרד כל אירוע רגיש שמופעל מחדש לפני השמירה.",
    restricted: "בחירה מוגבלת",
    restrictedHint: "המקור הנוכחי עשוי לכלול מידע פרטי או לא מצומצם. לא ניתן לבחור כעת אירוע זה כאן.",
    explicitHint: "האירוע עשוי לכלול מידע על הודעות, אנשים, קבוצות או חשבונות. בדקו את החיבור המקבל ואת הרשאותיו לפני הבחירה.",
    credentialHint: "שדה הנתונים מכיל הודעת מופע, לא פרטי התחברות מקוריים. מעטפת המשלוח הקיימת עדיין עשויה לכלול מידע רגיש.",
    confirmSensitive: "לבחור אירוע זה? יש לוודא שהחיבור המקבל מורשה לקבל את המידע שהוא עשוי לכלול.",
    knownLegacy: "אירוע ישן שנשמר",
    hiddenLegacy: "אירוע לא מוכר שנשמר (הערך מוסתר)",
    legacyHint: "המזהה אינו בקטלוג ה-API הנוכחי. הוא יישאר מסומן עד להסרה מפורשת מהטיוטה. אי אפשר לשמור אותו ללא שינוי.",
    removeLegacy: "הסרה מהטיוטה",
    removeLegacyConfirm: "להסיר את האירוע השמור מהטיוטה? השרת ישתנה רק בעת השמירה.",
    removeRestricted: "הסרת אירוע מוגבל מהטיוטה",
    restrictedRemoval: "הבחירה הקיימת נשמרת. הסרה היא פעולה מפורשת, ולא ניתן לבחור שוב את האירוע כאן.",
    confirmRestricted: "להסיר אירוע מוגבל קיים מהטיוטה? לא ניתן לבחור אותו שוב כאן.",
    selected: "נבחרו",
    allWarning: "בחרו לפחות אירוע אחד. ה-API מפרש רשימה ריקה כשהחיבור פעיל כבחירת כל האירועים (כולל רגישים).",
    clearWarning: "השבתת החיבור מנקה את בחירת האירועים שלו בשרת.",
    confirmClear: "ברור לי ששמירה במצב מושבת תנקה את האירועים שנבחרו.",
    legacyWarning: "יש להסדיר את הבחירות הישנות שאינן מוכרות לפני השמירה.",
    restrictedWarning: "לא ניתן להפעיל כאן אירוע מוגבל חדש. שמרו על התצורה הפעילה הקיימת או הסירו את האירוע במפורש.",
    emptyConfig: "לא הוחזרה תצורה שמורה. שום דבר לא הופעל.",
    loading: "קורא את הגדרות החיבור הנוכחיות…",
    unavailable: "לא ניתן לאמת את ההגדרות הנוכחיות. השמירה אינה זמינה.",
    changed: "ההגדרות השתנו מאז פתיחת הטיוטה. טענו ובדקו את התצורה הנוכחית לפני השמירה.",
    unknown: "לא ניתן לאמת את תוצאת השמירה. טענו את התצורה הנוכחית לפני החלטה נוספת. אין ניסיון חוזר אוטומטי.",
    reload: "טעינת ההגדרות הנוכחיות",
    reloadConfirm: "לטעון את ההגדרות הנוכחיות ולוותר על שינויים שלא נשמרו?",
    saved: "בחירת האירועים נשמרה ואומתה מול ההגדרות הנוכחיות בשרת.",
    notSaved: "הטיוטה אינה מוכנה לשמירה.",
    headerTargetWarning: "ליעד זה יש כותרות פרטיות קיימות. לא ניתן לשנות כאן את הכתובת או את הניתוב לפי אירוע. הגדירו יעד נפרד.",
    destinationSensitive: "היעד או היקף המדיה השתנו. אין להעביר מינויים רגישים קיימים. שמרו תחילה את הסרתם, או הגדירו ובדקו יעד חדש.",
    destinationReviewWarning: "בדקו ואשרו את היעד המקבל לפני הפעלת התצורה.",
    confirmDestination: "ווידאתי שהיעד המדויק הזה מורשה לקבל את האירועים שנבחרו ואת הגדרת המדיה.",
    mirrorUnavailable: "לא ניתן ליישב בבטחה את תצורת היעד הראשון הישנה עם רשימה זו. השמירה חסומה כדי למנוע שינוי של כותרות נסתרות או ניתוב.",
    headerUnavailable: "ליעד קיים יש הגדרות שלא ניתן לשמר בבטחה בעורך זה. לא ניתן לשמור את רשימת היעדים.",
    headerPreserved: "כותרות היעד הקיימות נשמרות בלי להציג את הערכים שלהן.",
    invalidDestination: "בדקו את השם וכתובת ה-HTTP(S) של כל יעד. שם הוא אופציונלי, ללא רווחים בהתחלה או בסוף.",
    noDestination: "יש להוסיף לפחות יעד אחד לפני השמירה.",
    removeDestination: "להסיר את היעד מהטיוטה? השמירה תסיר אותו מהשרת.",
    emptyDestinations: "לא הוחזרו יעדי Webhook שמורים. הוסיפו יעד כדי להתחיל.",
    nameOptional: "שם אופציונלי",
    storedNameWarning: "לא ניתן לשמר את השם השמור ללא שינוי. הזינו שם תקין לפני שמירת היעד.",
    unnamed: "יעד ללא שם",
    disabledClear: "מושבת; האירועים שנבחרו יימחקו בעת השמירה.",
    discarded: "דבר לא נשמר.",
    compatibilityHint: "מתקבל לצורך תאימות; הזמינות תלויה בספק. Baileys 7 אינו מפיק אירוע זה.",
  },
  el: {
    title: "Συνδρομές συμβάντων",
    routineSelect: "Επιλογή συνήθων συμβάντων",
    routineClear: "Εκκαθάριση συνήθων συμβάντων",
    routineHint: "Η μαζική επιλογή αφορά μόνο συνήθεις ειδοποιήσεις κύκλου ζωής του στιγμιοτύπου. Οι άλλες επιλογές διατηρούνται. Ελέγξτε την παραλήπτρια διασύνδεση: ανάλογα με τη ρύθμιση του διακομιστή, οι φάκελοι παράδοσης ενδέχεται να περιλαμβάνουν το κλειδί API του στιγμιοτύπου και άλλα ευαίσθητα στοιχεία.",
    explicit: "Ατομικός έλεγχος",
    reviewEvent: "Έλεγχος συμβάντος",
    sensitiveWarning: "Ελέγξτε χωριστά κάθε ευαίσθητο συμβάν που ενεργοποιείται για πρώτη φορά πριν την αποθήκευση.",
    restricted: "Περιορισμένη επιλογή",
    restrictedHint: "Η τρέχουσα πηγή ενδέχεται να περιλαμβάνει ιδιωτικά ή μη ελαχιστοποιημένα δεδομένα. Δεν επιτρέπεται νέα επιλογή εδώ.",
    explicitHint: "Το συμβάν μπορεί να περιλαμβάνει πληροφορίες για μηνύματα, άτομα, ομάδες ή λογαριασμούς. Ελέγξτε την παραλήπτρια διασύνδεση και την πρόσβασή της πριν την επιλογή.",
    credentialHint: "Το πεδίο δεδομένων περιέχει ειδοποίηση στιγμιοτύπου, όχι εγγενή διαπιστευτήρια. Ο υπάρχων φάκελος παράδοσης ενδέχεται ακόμη να περιέχει ευαίσθητα στοιχεία.",
    confirmSensitive: "Επιλογή αυτού του συμβάντος; Επιβεβαιώστε ότι η παραλήπτρια διασύνδεση έχει εξουσιοδότηση για τις πληροφορίες που μπορεί να περιέχει.",
    knownLegacy: "Αποθηκευμένο παλαιό συμβάν",
    hiddenLegacy: "Αποθηκευμένο άγνωστο συμβάν (η τιμή αποκρύπτεται)",
    legacyHint: "Το αναγνωριστικό δεν ανήκει στον τρέχοντα κατάλογο API. Παραμένει επιλεγμένο μέχρι να το αφαιρέσετε ρητά από το πρόχειρο. Δεν αποθηκεύεται ως έχει.",
    removeLegacy: "Αφαίρεση από το πρόχειρο",
    removeLegacyConfirm: "Αφαίρεση του αποθηκευμένου συμβάντος από το πρόχειρο; Ο διακομιστής αλλάζει μόνο κατά την αποθήκευση.",
    removeRestricted: "Αφαίρεση περιορισμένου συμβάντος",
    restrictedRemoval: "Η υπάρχουσα επιλογή διατηρείται. Η αφαίρεση είναι ρητή και δεν επιτρέπεται επανεπιλογή εδώ.",
    confirmRestricted: "Αφαίρεση του υπάρχοντος περιορισμένου συμβάντος; Δεν επιτρέπεται επανεπιλογή εδώ.",
    selected: "Επιλεγμένα",
    allWarning: "Επιλέξτε τουλάχιστον ένα συμβάν. Το API θεωρεί την κενή λίστα με ενεργή διασύνδεση ως επιλογή όλων των συμβάντων (και ευαίσθητων).",
    clearWarning: "Η απενεργοποίηση της διασύνδεσης διαγράφει τις επιλογές συμβάντων στον διακομιστή.",
    confirmClear: "Κατανοώ ότι η αποθήκευση ως ανενεργής θα διαγράψει τα επιλεγμένα συμβάντα.",
    legacyWarning: "Επιλύστε τις παλαιές άγνωστες επιλογές συμβάντων πριν από την αποθήκευση.",
    restrictedWarning: "Δεν επιτρέπεται νέα ενεργοποίηση περιορισμένου συμβάντος εδώ. Διατηρήστε την ενεργή υπάρχουσα ρύθμιση ή αφαιρέστε ρητά το συμβάν.",
    emptyConfig: "Δεν επιστράφηκε αποθηκευμένη ρύθμιση. Δεν ενεργοποιήθηκε τίποτα.",
    loading: "Ανάγνωση τρεχουσών ρυθμίσεων διασύνδεσης…",
    unavailable: "Δεν ήταν δυνατή η επαλήθευση των ρυθμίσεων. Η αποθήκευση δεν είναι διαθέσιμη.",
    changed: "Οι ρυθμίσεις άλλαξαν μετά το άνοιγμα του προχείρου. Φορτώστε εκ νέου και ελέγξτε τις τρέχουσες ρυθμίσεις πριν την αποθήκευση.",
    unknown: "Δεν ήταν δυνατή η επαλήθευση της αποθήκευσης. Φορτώστε τις τρέχουσες ρυθμίσεις πριν αποφασίσετε. Δεν γίνεται αυτόματη επανάληψη.",
    reload: "Φόρτωση τρεχουσών ρυθμίσεων",
    reloadConfirm: "Φόρτωση ρυθμίσεων και απόρριψη των μη αποθηκευμένων αλλαγών;",
    saved: "Οι επιλογές συμβάντων αποθηκεύτηκαν και επαληθεύτηκαν με τις τρέχουσες ρυθμίσεις του διακομιστή.",
    notSaved: "Το πρόχειρο δεν είναι έτοιμο για αποθήκευση.",
    headerTargetWarning: "Ο προορισμός διαθέτει υπάρχουσες ιδιωτικές κεφαλίδες. Η διεύθυνση ή η δρομολόγηση ανά συμβάν δεν αλλάζει εδώ. Ρυθμίστε χωριστό προορισμό.",
    destinationSensitive: "Ο προορισμός ή το εύρος πολυμέσων άλλαξε. Οι υπάρχουσες ευαίσθητες συνδρομές δεν μεταφέρονται. Αποθηκεύστε πρώτα την αφαίρεσή τους ή ρυθμίστε και ελέγξτε νέο προορισμό.",
    destinationReviewWarning: "Ελέγξτε και επιβεβαιώστε τον παραλήπτη προορισμό πριν την ενεργοποίηση.",
    confirmDestination: "Έχω ελέγξει ότι ο ακριβής αυτός προορισμός είναι εξουσιοδοτημένος να λαμβάνει τα επιλεγμένα συμβάντα και τη ρύθμιση πολυμέσων.",
    mirrorUnavailable: "Η παλαιά ρύθμιση πρώτου προορισμού δεν συμφωνεί με ασφάλεια με τη λίστα. Η αποθήκευση αποκλείστηκε για αποφυγή αλλαγής κρυφών κεφαλίδων ή δρομολόγησης.",
    headerUnavailable: "Ένας υπάρχων προορισμός έχει ρυθμίσεις που δεν διατηρούνται με ασφάλεια από αυτόν τον επεξεργαστή. Η αποθήκευση της λίστας δεν είναι διαθέσιμη.",
    headerPreserved: "Οι υπάρχουσες κεφαλίδες προορισμού διατηρούνται χωρίς εμφάνιση των τιμών τους.",
    invalidDestination: "Ελέγξτε το όνομα και τη διεύθυνση HTTP(S) κάθε προορισμού. Το όνομα είναι προαιρετικό, χωρίς αρχικά ή τελικά κενά.",
    noDestination: "Προσθέστε τουλάχιστον έναν προορισμό πριν την αποθήκευση.",
    removeDestination: "Αφαίρεση του προορισμού από το πρόχειρο; Η αποθήκευση θα τον αφαιρέσει από τον διακομιστή.",
    emptyDestinations: "Δεν επιστράφηκαν αποθηκευμένοι προορισμοί Webhook. Προσθέστε έναν προορισμό για να ξεκινήσετε.",
    nameOptional: "Προαιρετικό όνομα",
    storedNameWarning: "Το αποθηκευμένο όνομα δεν μπορεί να διατηρηθεί ως έχει. Εισαγάγετε έγκυρο όνομα πριν από την αποθήκευση του προορισμού.",
    unnamed: "Προορισμός χωρίς όνομα",
    disabledClear: "Ανενεργή· τα επιλεγμένα συμβάντα θα διαγραφούν κατά την αποθήκευση.",
    discarded: "Δεν αποθηκεύτηκε τίποτα.",
    compatibilityHint: "Αποδεκτό για συμβατότητα· η διαθεσιμότητα εξαρτάται από τον πάροχο. Το Baileys 7 δεν εκπέμπει αυτό το συμβάν.",
  },
};
export function eventSettingsCopy(language: string) {
  return messages[eventLocale(language)];
}
export function eventDescriptor(id: string): EventDescriptor | undefined {
  return byId.get(id);
}

// Do not normalize unknown or previously selected values when loading, or
// alter explicit/restricted/legacy selections in bulk. New restricted choices
// are not offered. Explicit sensitive selection is a separate human action.
export function setRoutineEvents(current: readonly string[], selected: boolean): string[] {
  const routine = EVENT_CATALOG.filter((e) => e.tier === "routine").map((e) => e.id);
  if (!selected) return current.filter((value) => !routine.includes(value));
  return [...current, ...routine.filter((value) => !current.includes(value))];
}
export function chooseEvent(current: readonly string[], id: string, selected: boolean, explicitReview = false): string[] {
  const descriptor = byId.get(id);
  if (!descriptor || descriptor.tier === "restricted") return [...current];
  if (!selected) return current.filter((value) => value !== id);
  if (current.includes(id) || (descriptor.tier === "explicit" && !explicitReview)) return [...current];
  return [...current, id];
}
export function removeStoredEvent(current: readonly string[], id: string, confirmed: boolean): string[] {
  const descriptor = byId.get(id);
  return confirmed && (!descriptor || descriptor.tier === "restricted") ? current.filter((value) => value !== id) : [...current];
}

export type Subscription = { enabled: boolean; events: string[] };
export type SelectionIssue = "legacyWarning" | "allWarning" | "confirmClear" | "restrictedWarning" | "sensitiveWarning";
export function requiresEventReview(id: string, original: Subscription, reviewed: readonly string[]): boolean {
  return byId.get(id)?.tier === "explicit" && (!original.enabled || !original.events.includes(id)) && !reviewed.includes(id);
}
export function selectionIssue(draft: Subscription, original: Subscription, clearConfirmed: boolean, reviewed: readonly string[] = []): SelectionIssue | null {
  if (draft.events.some((event) => !byId.has(event))) return "legacyWarning";
  if (draft.enabled && !draft.events.length) return "allWarning";
  if (draft.enabled && draft.events.some((event) => byId.get(event)?.tier === "restricted" &&
      (!original.enabled || !original.events.includes(event)))) return "restrictedWarning";
  if (draft.enabled && draft.events.some((event) => requiresEventReview(event, original, reviewed))) return "sensitiveWarning";
  if (!draft.enabled && (original.events.length > 0 || draft.events.length > 0) && !clearConfirmed) return "confirmClear";
  return null;
}
export function eventPayload(draft: Subscription, original: Subscription, clearConfirmed: boolean, reviewed: readonly string[] = []): Subscription | null {
  if (selectionIssue(draft, original, clearConfirmed, reviewed)) return null;
  return { enabled: draft.enabled, events: draft.enabled ? [...draft.events] : [] };
}
export function visibleLegacyId(value: string): string | null {
  // Only the documented historical typo has trustworthy protocol meaning.
  return value === "GROUP_UPDATE" ? value : null;
}

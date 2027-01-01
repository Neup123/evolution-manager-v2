import type { DraftIssue, PublicationKind, PublicationOutcome, RejectionReason } from "@/lib/messages/structured-message-compose";
import { structuredMessageCopy } from "@/lib/messages/structured-message-display";

export function structuredComposeCopy(language: unknown) {
  const base = structuredMessageCopy(language);
  const tr = (en: string, he: string, el: string) => base.lang === "he" ? he : base.lang === "el" ? el : en;
  const number = (value: number) => new Intl.NumberFormat(base.locale).format(value);
  const issues: Record<DraftIssue, string> = {
    unsupported: tr("This message option is not currently supported on this number.", "אפשרות ההודעה אינה נתמכת כרגע במספר זה.", "Αυτή η επιλογή μηνύματος δεν υποστηρίζεται τώρα σε αυτόν τον αριθμό."),
    "poll-name": tr("Enter a question of 1–255 characters.", "הזינו שאלה באורך 1–255 תווים.", "Εισαγάγετε ερώτηση 1–255 χαρακτήρων."),
    "poll-options": tr("Enter 2–10 nonblank choices, up to 100 characters each.", "הזינו 2–10 אפשרויות לא ריקות, עד 100 תווים כל אחת.", "Εισαγάγετε 2–10 μη κενές επιλογές, έως 100 χαρακτήρες η καθεμία."),
    "poll-duplicate": tr("Each choice must be different.", "כל אפשרות חייבת להיות ייחודית.", "Κάθε επιλογή πρέπει να είναι διαφορετική."),
    "event-name": tr("Enter an event name of 1–100 characters.", "הזינו שם אירוע באורך 1–100 תווים.", "Εισαγάγετε όνομα εκδήλωσης 1–100 χαρακτήρων."),
    "event-start": tr("Choose a valid, unambiguous start date and time in your device time zone. Clock-change gaps or repeated times are not accepted.", "בחרו תאריך ושעת התחלה תקינים וחד-משמעיים באזור הזמן של המכשיר. שעות חסרות או כפולות במעבר שעון אינן מתקבלות.", "Επιλέξτε έγκυρη και σαφή ημερομηνία και ώρα έναρξης στη ζώνη ώρας της συσκευής σας. Ώρες που λείπουν ή επαναλαμβάνονται κατά την αλλαγή ώρας δεν γίνονται δεκτές."),
    "event-end": tr("Choose an unambiguous end time that is not before the start.", "בחרו שעת סיום חד-משמעית שאינה לפני ההתחלה.", "Επιλέξτε σαφή ώρα λήξης, όχι πριν από την έναρξη."),
    "event-description": tr("The description must be no more than 2048 characters.", "התיאור יכול לכלול עד 2048 תווים.", "Η περιγραφή δεν πρέπει να υπερβαίνει τους 2048 χαρακτήρες."),
    "time-zone": tr("Your device time zone could not be verified.", "לא ניתן לאמת את אזור הזמן של המכשיר.", "Δεν ήταν δυνατή η επαλήθευση της ζώνης ώρας της συσκευής σας."),
  };
  const rejected: Record<RejectionReason, string> = {
    scope: tr("The selected account, number or chat could not be verified. No message was sent; refresh this chat and review again.", "לא ניתן היה לאמת את החשבון, המספר או השיחה שנבחרו. לא נשלחה הודעה; רעננו את השיחה ובדקו שוב.", "Δεν ήταν δυνατή η επαλήθευση του λογαριασμού, του αριθμού ή της συνομιλίας. Δεν στάλθηκε μήνυμα· ανανεώστε τη συνομιλία και ελέγξτε ξανά."),
    "not-ready": tr("This number is not ready to send. No message was sent; check the connection.", "המספר אינו מוכן לשליחה. לא נשלחה הודעה; בדקו את החיבור.", "Ο αριθμός δεν είναι έτοιμος για αποστολή. Δεν στάλθηκε μήνυμα· ελέγξτε τη σύνδεση."),
    unsupported: tr("This particular message type is not available on the current number. No message was sent.", "סוג הודעה זה אינו זמין במספר הנוכחי. לא נשלחה הודעה.", "Αυτός ο τύπος μηνύματος δεν είναι διαθέσιμος στον τρέχοντα αριθμό. Δεν στάλθηκε μήνυμα."),
    invalid: tr("The server rejected the message as invalid before sending. Review the fields.", "השרת דחה את ההודעה כלא תקינה לפני השליחה. בדקו את השדות.", "Ο διακομιστής απέρριψε το μη έγκυρο μήνυμα πριν από την αποστολή. Ελέγξτε τα πεδία."),
    recipient: tr("The server could not verify the exact selected recipient. No message was sent. Do not change the recipient to bypass the check.", "השרת לא הצליח לאמת את הנמען שנבחר. לא נשלחה הודעה. אין להחליף נמען כדי לעקוף את הבדיקה.", "Ο διακομιστής δεν μπόρεσε να επαληθεύσει τον συγκεκριμένο παραλήπτη. Δεν στάλθηκε μήνυμα. Μην αλλάξετε παραλήπτη για να παρακάμψετε τον έλεγχο."),
    group: tr("The server could not verify current membership of the selected ordinary group. No message was sent.", "השרת לא הצליח לאמת חברות עדכנית בקבוצה הרגילה שנבחרה. לא נשלחה הודעה.", "Ο διακομιστής δεν μπόρεσε να επαληθεύσει την τρέχουσα συμμετοχή στη συγκεκριμένη κανονική ομάδα. Δεν στάλθηκε μήνυμα."),
    safety: tr("The number’s outbound safety policy blocked this message. No message was sent. Check the policy; do not bypass the block.", "מדיניות בטיחות השליחה של המספר חסמה את ההודעה. לא נשלחה הודעה. בדקו את המדיניות; אין לעקוף את החסימה.", "Η πολιτική ασφαλείας αποστολής του αριθμού απέκλεισε το μήνυμα. Δεν στάλθηκε μήνυμα. Ελέγξτε την πολιτική· μην παρακάμψετε τον αποκλεισμό."),
  };
  return {
    ...base,
    poll: base.poll,
    event: base.event,
    notReady: tr("Number not ready", "המספר אינו מוכן", "Ο αριθμός δεν είναι έτοιμος"),
    create: (kind: PublicationKind) => kind === "poll" ? tr("Create poll", "יצירת סקר", "Δημιουργία δημοσκόπησης") : tr("Create event", "יצירת אירוע", "Δημιουργία εκδήλωσης"),
    send: (kind: PublicationKind) => kind === "poll" ? tr("Send poll", "שליחת סקר", "Αποστολή δημοσκόπησης") : tr("Send event", "שליחת אירוע", "Αποστολή εκδήλωσης"),
    recipient: tr("Selected chat", "השיחה שנבחרה", "Επιλεγμένη συνομιλία"),
    sender: tr("Sending number", "המספר השולח", "Αριθμός αποστολής"),
    group: tr("Selected group", "הקבוצה שנבחרה", "Επιλεγμένη ομάδα"),
    groupIdentity: tr("Verified group address", "כתובת הקבוצה שאומתה", "Επαληθευμένη διεύθυνση ομάδας"),
    verify: tr("Verifying the selected chat…", "מאמתים את השיחה שנבחרה…", "Επαλήθευση της επιλεγμένης συνομιλίας…"),
    review: tr("Review", "בדיקה", "Έλεγχος"),
    preview: tr("Preview only. Nothing has been sent.", "תצוגה מקדימה בלבד. דבר לא נשלח.", "Μόνο προεπισκόπηση. Δεν έχει σταλεί τίποτα."),
    reviewHint: tr("Review the selected chat and message. The server still applies the number’s safety limits.", "בדקו את השיחה שנבחרה ואת ההודעה. השרת עדיין מחיל את מגבלות הבטיחות של המספר.", "Ελέγξτε τη συνομιλία και το μήνυμα. Ο διακομιστής εξακολουθεί να εφαρμόζει τα όρια ασφαλείας του αριθμού."),
    cancel: tr("Cancel", "ביטול", "Ακύρωση"),
    close: tr("Close", "סגירה", "Κλείσιμο"),
    back: tr("Back to edit", "חזרה לעריכה", "Επιστροφή στην επεξεργασία"),
    question: tr("Question", "שאלה", "Ερώτηση"),
    choice: (index: number) => tr(`Choice ${number(index)}`, `אפשרות ${number(index)}`, `Επιλογή ${number(index)}`),
    removeChoice: (index: number) => tr(`Remove choice ${number(index)}`, `הסרת אפשרות ${number(index)}`, `Κατάργηση επιλογής ${number(index)}`),
    addChoice: tr("Add choice", "הוספת אפשרות", "Προσθήκη επιλογής"),
    multiple: tr("Allow multiple choices", "לאפשר בחירה בכמה אפשרויות", "Να επιτρέπονται πολλαπλές επιλογές"),
    addOption: tr("Allow participants to add choices in WhatsApp", "לאפשר למשתתפים להוסיף אפשרויות ב-WhatsApp", "Να επιτρέπεται στους συμμετέχοντες να προσθέτουν επιλογές στο WhatsApp"),
    eventName: tr("Event name", "שם האירוע", "Όνομα εκδήλωσης"),
    start: tr("Start date and time", "תאריך ושעת התחלה", "Ημερομηνία και ώρα έναρξης"),
    end: tr("End date and time (optional)", "תאריך ושעת סיום (אופציונלי)", "Ημερομηνία και ώρα λήξης (προαιρετικά)"),
    description: tr("Description (optional)", "תיאור (אופציונלי)", "Περιγραφή (προαιρετικά)"),
    timeZone: tr("Device time zone", "אזור הזמן של המכשיר", "Ζώνη ώρας συσκευής"),
    timeZoneChanged: tr("The device time zone changed. Go back and review the event again.", "אזור הזמן של המכשיר השתנה. חזרו ובדקו את האירוע שוב.", "Η ζώνη ώρας της συσκευής άλλαξε. Επιστρέψτε και ελέγξτε ξανά την εκδήλωση."),
    offsets: tr("Reviewed time offsets", "הפרשי הזמן שנבדקו", "Ελεγμένες διαφορές ώρας"),
    sending: tr("Sending… please wait.", "שולחים… נא להמתין.", "Αποστολή… παρακαλώ περιμένετε."),
    sendingHint: tr("Leaving this screen cannot cancel a request already submitted.", "יציאה מהמסך אינה יכולה לבטל בקשה שכבר נשלחה לשרת.", "Η έξοδος από την οθόνη δεν μπορεί να ακυρώσει αίτημα που έχει ήδη υποβληθεί."),
    heldReview: tr("Review locked message", "בדיקת ההודעה הנעולה", "Έλεγχος κλειδωμένου μηνύματος"),
    previousFinished: tr("The previous request finished. Check the existing conversation before preparing another message.", "הבקשה הקודמת הסתיימה. בדקו את השיחה לפני הכנת הודעה נוספת.", "Το προηγούμενο αίτημα ολοκληρώθηκε. Ελέγξτε την υπάρχουσα συνομιλία πριν ετοιμάσετε νέο μήνυμα."),
    scopeChanged: tr("The current chat or account changed. Close this review.", "השיחה או החשבון הנוכחיים השתנו. סגרו את הבדיקה.", "Η τρέχουσα συνομιλία ή ο λογαριασμός άλλαξε. Κλείστε αυτόν τον έλεγχο."),
    latchFull: tr("An unresolved publication must be reviewed before sending again.", "יש לבדוק שליחה שלא הוכרעה לפני שליחה נוספת.", "Πρέπει να ελεγχθεί μια εκκρεμής αποστολή πριν από νέα αποστολή."),
    issue: (value: DraftIssue) => issues[value],
    outcome: (value: PublicationOutcome) => {
      if (value.kind === "accepted") return {
        title: tr("Message accepted", "ההודעה התקבלה לשליחה", "Το μήνυμα έγινε αποδεκτό"),
        detail: tr("WhatsApp accepted the publication. Delivery is not verified. Check the conversation for the message.", "WhatsApp קיבל את ההודעה לשליחה. המסירה לא אומתה. בדקו את השיחה.", "Το WhatsApp αποδέχθηκε τη δημοσίευση. Η παράδοση δεν έχει επαληθευτεί. Ελέγξτε τη συνομιλία."),
      };
      if (value.kind === "rejected") return {
        title: tr("Not sent", "לא נשלח", "Δεν στάλθηκε"),
        detail: rejected[value.reason] + (value.waitSeconds ? " " + tr(`Server wait: ${number(value.waitSeconds)} seconds.`, `זמן המתנה לפי השרת: ${number(value.waitSeconds)} שניות.`, `Αναμονή διακομιστή: ${number(value.waitSeconds)} δευτερόλεπτα.`) : ""),
      };
      return {
        title: tr("Send not confirmed", "השליחה לא אומתה", "Η αποστολή δεν επιβεβαιώθηκε"),
        detail: tr("This draft is locked because the message may have been accepted. Close and check the existing conversation in WhatsApp or the Manager. Do not resend or try a fallback while the outcome is unresolved.", "הטיוטה נעולה משום שייתכן שההודעה התקבלה לשליחה. סגרו ובדקו את השיחה ב-WhatsApp או במנהל. אין לשלוח שוב או לנסות דרך חלופית כל עוד התוצאה אינה ברורה.", "Το πρόχειρο έχει κλειδωθεί επειδή το μήνυμα ενδέχεται να έγινε αποδεκτό. Κλείστε και ελέγξτε τη συνομιλία στο WhatsApp ή στη διαχείριση. Μην επαναλάβετε την αποστολή και μην χρησιμοποιήσετε εναλλακτικό τρόπο όσο το αποτέλεσμα εκκρεμεί."),
      };
    },
  };
}

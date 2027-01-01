type Labels = readonly [en: string, he: string, el: string];
const reasons: Record<string, Labels> = {
  cooldown: ["Cooling-off period", "תקופת המתנה", "Περίοδος αναμονής"],
  campaigns_forbidden: ["Number not allowed to send campaigns", "המספר אינו מורשה לשלוח קמפיינים", "Ο αριθμός δεν επιτρέπεται να στέλνει καμπάνιες"],
  number_not_selected: ["Number not selected for this campaign", "המספר לא נבחר לקמפיין זה", "Ο αριθμός δεν επιλέχθηκε για αυτή την καμπάνια"],
  cold_opening_cap: ["Limit for new or inactive contacts reached", "מכסת הפניות לאנשי קשר חדשים או לא פעילים נוצלה", "Εξαντλήθηκε το όριο νέων ή ανενεργών επαφών"],
  missing_template: ["No template for the recipient language", "אין תבנית לשפת הנמען", "Δεν υπάρχει πρότυπο για τη γλώσσα του παραλήπτη"],
  invalid_media_reference: ["Media file reference is invalid or unavailable", "ההפניה לקובץ המדיה אינה תקינה או זמינה", "Η αναφορά αρχείου πολυμέσων δεν είναι έγκυρη ή διαθέσιμη"],
  invalid_quick_replies: ["Interactive choices are invalid after replacing variables", "אפשרויות הבחירה אינן תקינות לאחר החלפת המשתנים", "Οι διαδραστικές επιλογές δεν είναι έγκυρες μετά την αντικατάσταση μεταβλητών"],
  invalid_media_caption: ["Rendered media caption exceeds 1024 characters", "כיתוב המדיה לאחר החלפת המשתנים חורג מ־1024 תווים", "Η τελική λεζάντα πολυμέσων υπερβαίνει τους 1024 χαρακτήρες"],
  campaign_media_dispatch_unavailable: ["Media campaign sending is not enabled", "שליחת קמפיין מדיה אינה מופעלת", "Η αποστολή καμπάνιας πολυμέσων δεν είναι ενεργή"],
  invalid_opt_out_line: ["Opt-out line is invalid", "שורת ההסרה אינה תקינה", "Η γραμμή εξαίρεσης δεν είναι έγκυρη"],
  already_processed: ["Recipient already processed", "הנמען כבר טופל", "Ο παραλήπτης έχει ήδη υποβληθεί σε επεξεργασία"],
  no_senders: ["No sending numbers available", "אין מספרים שולחים זמינים", "Δεν υπάρχουν διαθέσιμοι αριθμοί αποστολής"],
  opted_out: ["Recipient opted out", "הנמען ביקש הסרה", "Ο παραλήπτης ζήτησε εξαίρεση"],
  no_eligible_sender: ["No eligible sending number", "אין מספר שולח מתאים", "Δεν υπάρχει επιλέξιμος αριθμός αποστολής"],
  sticky_sender_unavailable: ["Previous sending number unavailable", "המספר השולח הקודם אינו זמין", "Ο προηγούμενος αριθμός αποστολής δεν είναι διαθέσιμος"],
  disconnected: ["Disconnected", "מנותק", "Αποσυνδεδεμένος"],
  mandatory_routing: ["Required routing match not met", "לא נמצאה התאמת ניתוב נדרשת", "Δεν βρέθηκε υποχρεωτική αντιστοίχιση δρομολόγησης"],
  sender_enrollment_required: ["Number requires approval for this campaign", "נדרש אישור למספר בקמפיין זה", "Ο αριθμός χρειάζεται έγκριση για αυτή την καμπάνια"],
  campaign_warmup_required: ["Warm-up template required", "נדרשת תבנית חימום", "Απαιτείται πρότυπο προθέρμανσης"],
  safety_tracking_disabled: ["Outreach tracking is disabled for this number", "מעקב הפניות כבוי במספר השולח", "Η παρακολούθηση νέων επαφών είναι ανενεργή στον αριθμό αποστολής"],
  sender_opt_out_paused: ["Number paused after opt-outs", "המספר הושהה בעקבות בקשות הסרה", "Ο αριθμός τέθηκε σε παύση μετά από εξαιρέσεις"],
  opt_out_rate_unavailable: ["Opt-out rate unavailable", "שיעור בקשות ההסרה אינו זמין", "Το ποσοστό εξαιρέσεων δεν είναι διαθέσιμο"],
  coordinates_missing: ["Location needed for Shabbat check", "נדרש מיקום לבדיקת שבת", "Απαιτείται τοποθεσία για τον έλεγχο Σαββάτου"],
  timezone_unknown: ["Time zone unknown", "אזור זמן לא ידוע", "Άγνωστη ζώνη ώρας"],
};
const categories: Record<string, Labels> = {
  NEW: ["New", "חדש", "Νέα επαφή"],
  DORMANT: ["Dormant", "לא פעיל", "Ανενεργή επαφή"],
  ENGAGED: ["Engaged", "פעיל", "Ενεργή επαφή"],
  NON_DIRECT: ["Non-direct", "לא ישיר", "Μη άμεση επαφή"],
  COLD: ["New or dormant", "חדש או לא פעיל", "Νέα ή ανενεργή επαφή"],
};
function label(map: Record<string, Labels>, value: unknown, language: string, fallback: Labels) {
  const locale = language.split("-")[0];
  const labels = typeof value === "string" && Object.prototype.hasOwnProperty.call(map, value) ? map[value] : fallback;
  return labels[locale === "he" ? 1 : locale === "el" ? 2 : 0];
}
export const planningReason = (value: unknown, language: string) =>
  label(reasons, value, language, ["Reason unavailable", "הסיבה אינה זמינה", "Η αιτία δεν είναι διαθέσιμη"]);
export const outreachLabel = (value: unknown, language: string) =>
  label(categories, value, language, ["Category unavailable", "הסוג אינו זמין", "Η κατηγορία δεν είναι διαθέσιμη"]);

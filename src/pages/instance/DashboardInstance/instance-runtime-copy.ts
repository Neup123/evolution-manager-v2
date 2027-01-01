import type { NativeSocketStatus, RuntimeAuthStore, RuntimeLoginFailureKind } from "@/lib/queries/instance/runtime-state";

export function instanceRuntimeCopy(language: string) {
  const languageCode = language.toLowerCase().split("-")[0];
  const locale = languageCode === "he" ? "he-IL" : languageCode === "el" ? "el-GR" : "en-US";
  const tr = (en: string, he: string, el: string) => languageCode === "he" ? he : languageCode === "el" ? el : en;
  const states: Record<NativeSocketStatus, string> = {
    idle: tr("Idle", "לא פעיל", "Σε αδράνεια"),
    connecting: tr("Connecting", "מתחבר", "Σύνδεση σε εξέλιξη"),
    open: tr("Open", "פתוח", "Ανοικτή"),
    closing: tr("Closing", "נסגר", "Κλείσιμο σε εξέλιξη"),
    reconnecting: tr("Reconnecting", "מתחבר מחדש", "Επανασύνδεση"),
    closed: tr("Closed", "סגור", "Κλειστή"),
    destroyed: tr("Released", "שוחרר", "Αποδεσμευμένη"),
  };
  const stores: Record<RuntimeAuthStore, string> = {
    "provider-files": tr("Provider files", "קובצי הספק", "Αρχεία παρόχου"),
    redis: "Redis",
    database: tr("Database", "מסד נתונים", "Βάση δεδομένων"),
  };
  const failures: Record<RuntimeLoginFailureKind, string> = {
    "logged-out": tr("WhatsApp reports that this session was signed out.", "WhatsApp מדווח שהחיבור נותק.", "Το WhatsApp αναφέρει ότι η συνεδρία αποσυνδέθηκε."),
    "temporarily-banned": tr("WhatsApp reports a temporary restriction. Review the account before connecting again.", "WhatsApp מדווח על הגבלה זמנית. בדקו את החשבון לפני חיבור מחדש.", "Το WhatsApp αναφέρει προσωρινό περιορισμό. Ελέγξτε τον λογαριασμό πριν συνδεθείτε ξανά."),
    locked: tr("WhatsApp reports a locked account. Review the account in WhatsApp.", "WhatsApp מדווח שהחשבון נעול. בדקו את החשבון ב־WhatsApp.", "Το WhatsApp αναφέρει κλειδωμένο λογαριασμό. Ελέγξτε τον λογαριασμό στο WhatsApp."),
    banned: tr("WhatsApp reports an account ban. Review the account and provider guidance.", "WhatsApp מדווח שהחשבון נחסם. בדקו את החשבון ואת הנחיות הספק.", "Το WhatsApp αναφέρει αποκλεισμό λογαριασμού. Ελέγξτε τον λογαριασμό και τις οδηγίες του παρόχου."),
    "client-outdated": tr("WhatsApp reports an outdated client. Contact the system administrator.", "WhatsApp מדווח שגרסת החיבור ישנה. פנו למנהל המערכת.", "Το WhatsApp αναφέρει παλιά έκδοση πελάτη. Επικοινωνήστε με τον διαχειριστή του συστήματος."),
    "bad-client": tr("WhatsApp did not accept the client. Contact the system administrator.", "WhatsApp לא אישר את החיבור. פנו למנהל המערכת.", "Το WhatsApp δεν αποδέχθηκε τον πελάτη. Επικοινωνήστε με τον διαχειριστή του συστήματος."),
    "server-error": tr("WhatsApp reports a server-side connection failure. Refresh the status to check again.", "WhatsApp מדווח על כשל חיבור בצד השרת. רעננו את המצב לבדיקה חוזרת.", "Το WhatsApp αναφέρει σφάλμα σύνδεσης στον διακομιστή. Ανανεώστε την κατάσταση για νέο έλεγχο."),
    unknown: tr("The provider reported a login failure. Check the current connection status.", "הספק דיווח על כשל התחברות. בדקו את מצב החיבור הנוכחי.", "Ο πάροχος ανέφερε αποτυχία σύνδεσης. Ελέγξτε την τρέχουσα κατάσταση."),
  };
  return {
    locale,
    states,
    stores,
    failures,
    title: tr("Current connection details", "פרטי החיבור הנוכחי", "Στοιχεία τρέχουσας σύνδεσης"),
    intro: tr("Read-only status from the current Baileys instance. An open socket alone is not proof of send readiness.", "מצב לקריאה בלבד מהחיבור הנוכחי של Baileys. חיבור פתוח לבדו אינו הוכחה למוכנות לשליחה.", "Κατάσταση μόνο για ανάγνωση από την τρέχουσα σύνδεση Baileys. Μια ανοικτή σύνδεση δεν αποδεικνύει από μόνη της ετοιμότητα αποστολής."),
    storedState: tr("Stored instance status", "מצב החיבור השמור", "Αποθηκευμένη κατάσταση"),
    serviceState: tr("Service-reported state", "מצב שדווח מהשירות", "Κατάσταση από την υπηρεσία"),
    socketState: tr("Native socket state", "מצב החיבור בפועל", "Κατάσταση εγγενούς σύνδεσης"),
    version: tr("Baileys package version", "גרסת חבילת Baileys", "Έκδοση πακέτου Baileys"),
    readiness: tr("Connection send readiness", "מוכנות החיבור לשליחה", "Ετοιμότητα σύνδεσης για αποστολή"),
    ready: tr("Connection ready", "החיבור מוכן", "Η σύνδεση είναι έτοιμη"),
    notReady: tr("Connection not ready", "החיבור עדיין לא מוכן", "Η σύνδεση δεν είναι έτοιμη"),
    unknown: tr("Not verified", "לא אומת", "Δεν έχει επαληθευτεί"),
    store: tr("Current session store", "אחסון ההתחברות הנוכחי", "Τρέχουσα αποθήκευση συνεδρίας"),
    lifecycle: tr("Native socket lifecycle", "ניהול חיבור מובנה", "Εγγενής κύκλος ζωής σύνδεσης"),
    lifecycleEnabled: tr("Enabled", "מופעל", "Ενεργός"),
    legacyLifecycle: tr("Legacy lifecycle", "ניהול חיבור קודם", "Προηγούμενος κύκλος ζωής"),
    limits: tr("This is connection readiness only. Recipient rules, pauses and number limits still apply.", "זוהי מוכנות החיבור בלבד. כללי הנמענים, ההשהיות ומגבלות המספר עדיין חלים.", "Αφορά μόνο την ετοιμότητα σύνδεσης. Οι κανόνες παραληπτών, οι παύσεις και τα όρια αριθμού εξακολουθούν να ισχύουν."),
    unavailable: tr("Current Baileys evidence is unavailable. Sending readiness has not been verified.", "נתוני Baileys הנוכחיים אינם זמינים. המוכנות לשליחה לא אומתה.", "Τα τρέχοντα στοιχεία Baileys δεν είναι διαθέσιμα. Η ετοιμότητα αποστολής δεν έχει επαληθευτεί."),
    loading: tr("Reading connection details…", "קורא את פרטי החיבור…", "Ανάγνωση στοιχείων σύνδεσης…"),
    refresh: tr("Refresh connection details", "רענון פרטי החיבור", "Ανανέωση στοιχείων σύνδεσης"),
    lastRead: tr("Last read", "קריאה אחרונה", "Τελευταία ανάγνωση"),
    loginFailure: tr("Login failed", "ההתחברות נכשלה", "Η σύνδεση απέτυχε"),
    passkeyRequired: tr("Passkey required", "נדרש מפתח גישה", "Απαιτείται κλειδί πρόσβασης"),
    passkeyHelp: tr("WhatsApp requires a passkey for this connection. The Manager cannot collect or complete it. Review the provider's instructions; no automatic retry is made.", "WhatsApp דורש מפתח גישה לחיבור הזה. הממשק אינו יכול לבקש או להשלים את האימות. בדקו את הנחיות הספק; לא יתבצע ניסיון חוזר אוטומטי.", "Το WhatsApp απαιτεί κλειδί πρόσβασης για αυτή τη σύνδεση. Το Manager δεν μπορεί να ζητήσει ή να ολοκληρώσει αυτή την επαλήθευση. Ελέγξτε τις οδηγίες του παρόχου· δεν γίνεται αυτόματη επανάληψη."),
    reportedExpiry: tr("Provider-reported end of restriction", "סיום ההגבלה לפי דיווח הספק", "Λήξη περιορισμού σύμφωνα με τον πάροχο"),
    close: tr("Close", "סגירה", "Κλείσιμο"),
    setupTitle: tr("Connection setup", "הגדרת החיבור", "Ρύθμιση σύνδεσης"),
    setupBlocked: tr("The last verified native connection is active or transitioning. Refresh its status before requesting another connection code.", "החיבור שאומת לאחרונה פעיל או נמצא בתהליך שינוי. רעננו את מצבו לפני בקשת קוד התחברות נוסף.", "Η τελευταία επαληθευμένη εγγενής σύνδεση είναι ενεργή ή σε μετάβαση. Ανανεώστε την κατάστασή της πριν ζητήσετε νέο κωδικό σύνδεσης."),
    setupUnavailable: tr("Connection setup is unavailable in this session. Reopen the instance in the current account.", "הגדרת החיבור אינה זמינה בהתחברות זו. פתחו מחדש את החיבור בחשבון הנוכחי.", "Η ρύθμιση σύνδεσης δεν είναι διαθέσιμη σε αυτή τη συνεδρία. Ανοίξτε ξανά τη σύνδεση στον τρέχοντα λογαριασμό."),
    setupIdentityUnknown: tr("This instance has not been verified for the current connection. Refresh the connection details before requesting a code.", "החיבור הזה לא אומת בחשבון הנוכחי. רעננו את פרטי החיבור לפני בקשת קוד.", "Η σύνδεση του τρέχοντος λογαριασμού δεν έχει επαληθευτεί. Ανανεώστε τα στοιχεία σύνδεσης πριν ζητήσετε κωδικό."),
    requestPending: tr("Requesting a connection code…", "מבקש קוד התחברות…", "Αίτημα για κωδικό σύνδεσης…"),
    previousPending: tr("A connection request is still in progress.", "בקשת התחברות עדיין מתבצעת.", "Ένα αίτημα σύνδεσης βρίσκεται ακόμη σε εξέλιξη."),
    requestFailed: tr("Could not obtain a connection code. Review the current connection status before trying again.", "לא ניתן לקבל קוד התחברות. בדקו את מצב החיבור הנוכחי לפני ניסיון נוסף.", "Δεν ήταν δυνατή η λήψη κωδικού σύνδεσης. Ελέγξτε την τρέχουσα κατάσταση πριν δοκιμάσετε ξανά."),
    noCode: tr("No connection code was returned. Review the current connection status.", "לא התקבל קוד התחברות. בדקו את מצב החיבור הנוכחי.", "Δεν επιστράφηκε κωδικός σύνδεσης. Ελέγξτε την τρέχουσα κατάσταση."),
    noRetry: tr("Closing this dialog does not retry the connection request.", "סגירת החלון אינה שולחת בקשת התחברות נוספת.", "Το κλείσιμο του παραθύρου δεν επαναλαμβάνει το αίτημα σύνδεσης."),
  };
}

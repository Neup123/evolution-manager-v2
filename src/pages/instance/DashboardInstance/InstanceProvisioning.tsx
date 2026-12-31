import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { Instance } from "@/types/evolution.types";

type Props = {
  instance: Pick<Instance, "id" | "name" | "integration" | "number" | "businessId">;
  hasToken: boolean;
  isGo: boolean;
};

export function InstanceProvisioning({instance, hasToken, isGo}: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.toLowerCase().split("-")[0];
  const tr = (en: string, he: string, el: string) => locale === "he" ? he : locale === "el" ? el : en;
  const title = tr("Number setup", "הגדרת מספר", "Ρύθμιση αριθμού");
  const notProvided = tr("Not provided", "לא הוגדר", "Δεν έχει οριστεί");
  const providers: Record<string, string> = {
    "WHATSAPP-BAILEYS": t("instance.form.integration.baileys"),
    "WHATSAPP-BUSINESS": t("instance.form.integration.whatsapp"),
    EVOLUTION: t("instance.form.integration.evolution"),
    EVOLUTION_GO: "Evolution Go",
  };
  const provider = Object.prototype.hasOwnProperty.call(providers, instance.integration)
    ? providers[instance.integration] : instance.integration;
  const row = "min-w-0 space-y-1 break-words";
  return <section aria-label={title} className="w-full min-w-0 space-y-3 rounded-lg border p-3">
    <h3 className="font-semibold">{title}</h3>
    <p className="text-sm text-muted-foreground">{tr(
      "Read-only. These values identify the original connection; number policies and templates are edited separately.",
      "לצפייה בלבד. הערכים האלה מזהים את החיבור המקורי; מדיניות המספר והתבניות ניתנות לעריכה בנפרד.",
      "Μόνο για ανάγνωση. Αυτές οι τιμές προσδιορίζουν την αρχική σύνδεση· οι πολιτικές αριθμού και τα πρότυπα ρυθμίζονται ξεχωριστά."
    )}</p>
    <dl className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className={row}>
        <dt className="font-medium">{tr("Instance name", "שם החיבור", "Όνομα σύνδεσης")}</dt>
        <dd><bdi>{instance.name || notProvided}</bdi></dd>
        <dd className="text-sm text-muted-foreground">{tr(
          "API calls and the connection session use this name.",
          "קריאות API והחיבור לספק משתמשים בשם הזה.",
          "Οι κλήσεις API και η συνεδρία σύνδεσης χρησιμοποιούν αυτό το όνομα."
        )}</dd>
      </div>
      <div className={row}>
        <dt className="font-medium">{tr("Connection provider", "ספק החיבור", "Πάροχος σύνδεσης")}</dt>
        <dd><bdi>{provider || notProvided}</bdi></dd>
        <dd className="text-sm text-muted-foreground">{tr(
          "A different provider needs a separate connection and credentials.",
          "ספק אחר דורש חיבור ופרטי גישה נפרדים.",
          "Ένας άλλος πάροχος απαιτεί ξεχωριστή σύνδεση και στοιχεία πρόσβασης."
        )}</dd>
      </div>
      {!isGo && <div className={row}>
        <dt className="font-medium">{tr("Number entered at setup", "המספר שהוזן בהגדרה", "Αριθμός που δηλώθηκε στη ρύθμιση")}</dt>
        <dd>{instance.number ? <bdi dir="ltr">{instance.number}</bdi> : notProvided}</dd>
        <dd className="text-sm text-muted-foreground">{tr(
          "This saved value is not edited here. The connected number comes from the current provider session.",
          "הערך השמור לא נערך כאן. המספר המחובר מתקבל מהחיבור הנוכחי לספק.",
          "Η αποθηκευμένη τιμή δεν αλλάζει εδώ. Ο συνδεδεμένος αριθμός προέρχεται από την τρέχουσα συνεδρία του παρόχου."
        )}</dd>
      </div>}
      {!isGo && (instance.integration === "WHATSAPP-BUSINESS" || !!instance.businessId) && <div className={row}>
        <dt className="font-medium">{tr("WhatsApp Business ID", "מזהה WhatsApp Business", "Αναγνωριστικό WhatsApp Business")}</dt>
        <dd>{instance.businessId ? <bdi dir="ltr">{instance.businessId}</bdi> : notProvided}</dd>
        <dd className="text-sm text-muted-foreground">{tr(
          "This ID links the connection to its WhatsApp Business account.",
          "המזהה משייך את החיבור לחשבון WhatsApp Business שלו.",
          "Αυτό το αναγνωριστικό συνδέει τη σύνδεση με τον λογαριασμό WhatsApp Business."
        )}</dd>
      </div>}
      <div className={row}>
        <dt className="font-medium">{tr("API token", "מפתח API", "Διακριτικό API")}</dt>
        <dd>{hasToken ? tr("Configured; not shown here.", "מוגדר; לא מוצג כאן.", "Έχει οριστεί· δεν εμφανίζεται εδώ.") : notProvided}</dd>
        <dd className="text-sm text-muted-foreground">{tr(
          "Existing integrations use this credential. This page does not change it.",
          "חיבורים קיימים משתמשים במפתח הזה. לא ניתן לשנות אותו במסך זה.",
          "Οι υπάρχουσες διασυνδέσεις χρησιμοποιούν αυτό το διαπιστευτήριο. Δεν αλλάζει από αυτή τη σελίδα."
        )}</dd>
      </div>
    </dl>
    {isGo && <Link className="inline-flex min-h-11 items-center underline underline-offset-4"
      to={"/manager/instance/" + encodeURIComponent(instance.id) + "/proxy"}>
      {tr("Edit proxy settings", "עריכת הגדרות פרוקסי", "Επεξεργασία ρυθμίσεων διακομιστή μεσολάβησης")}
    </Link>}
  </section>;
}

import { useTranslation } from "react-i18next";
import type { CampaignMessageType } from "@/lib/campaign-media";

export function LinkPreviewOption({ value, hasButtons, languageCode, messageType="text", onChange }: { value?: boolean; hasButtons: boolean; languageCode: string; messageType?: CampaignMessageType|null; onChange: (value: boolean) => void }) {
  const { i18n } = useTranslation();
  const language = i18n.language.toLowerCase();
  const tr = (en: string, he: string, el: string) => language.startsWith("he") ? he : language.startsWith("el") ? el : en;
  const unsupported=hasButtons||messageType!=="text";
  return <div className="space-y-1 text-sm">
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={!unsupported && (value ?? true)} disabled={unsupported} onChange={event => onChange(event.target.checked)} />
      {tr("Request link preview", "בקשת תצוגה מקדימה לקישור", "Αίτημα προεπισκόπησης συνδέσμου")} ({languageCode})
    </label>
    <p className="text-muted-foreground">{unsupported ? tr("Link previews apply to plain-text messages without buttons.", "תצוגה מקדימה לקישור זמינה להודעות טקסט ללא כפתורים.", "Οι προεπισκοπήσεις συνδέσμων ισχύουν για απλά μηνύματα χωρίς κουμπιά.") : tr("A preview depends on the link and recipient app; the URL remains in the message.", "התצוגה תלויה בקישור ובאפליקציה של הנמען; הכתובת נשארת בהודעה.", "Η προεπισκόπηση εξαρτάται από τον σύνδεσμο και την εφαρμογή· το URL παραμένει στο μήνυμα.")}</p>
  </div>;
}

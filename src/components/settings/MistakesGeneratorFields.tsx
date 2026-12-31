import { useTranslation } from "react-i18next";
import { FormInput, FormSwitch } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { MistakesGeneratorSettings } from "@/types/evolution.types";

export function MistakesGeneratorFields({ settings }: { settings?: MistakesGeneratorSettings | null } = {}) {
  const { i18n } = useTranslation();
  const language = i18n.language.toLowerCase().split("-")[0];
  const tr = (en: string, he: string, el: string) => language === "he" ? he : language === "el" ? el : en;
  const cumulative = settings?.mode === "cumulative";
  return (
    <div className="space-y-4">
      <FormSwitch name="mistakesEnabled" label={tr("Enable mistakes generator", "הפעלת מחולל שגיאות הקלדה", "Ενεργοποίηση γεννήτριας λαθών πληκτρολόγησης")} />
      {cumulative ? <div className="rounded-md border p-3 text-sm">
        <p className="font-medium">{tr("Cumulative mistakes mode", "מצב שגיאות מצטברות", "Λειτουργία σωρευτικών λαθών")}</p>
        <p>{tr("Characters per mistake", "תווים לכל שגיאה", "Χαρακτήρες ανά λάθος")}: <bdi dir="ltr">{settings?.charactersPerMistake?.toLocaleString(i18n.language) ?? "—"}</bdi></p>
        <p className="mt-1 text-muted-foreground">{tr("The existing interval is read-only here: changing it requires checking existing mistake counters. The probability settings do not apply in cumulative mode.", "מרווח התווים הקיים מוצג לקריאה בלבד: שינוי שלו דורש בדיקה של מוני השגיאות הקיימים. הגדרות ההסתברות אינן חלות במצב מצטבר.", "Το υπάρχον διάστημα εμφανίζεται μόνο για ανάγνωση: η αλλαγή του απαιτεί έλεγχο των υπαρχόντων μετρητών λαθών. Οι ρυθμίσεις πιθανότητας δεν ισχύουν στη σωρευτική λειτουργία.")}</p>
      </div> : <div className="grid gap-4 md:grid-cols-3">
        <FormInput name="mistakesMinLetters" label={tr("Minimum letters", "מספר אותיות מזערי", "Ελάχιστα γράμματα")}>
          <Input type="number" min={0} max={1000} />
        </FormInput>
        <FormInput name="mistakesMaxLetters" label={tr("Maximum letters", "מספר אותיות מרבי", "Μέγιστα γράμματα")}>
          <Input type="number" min={0} max={1000} />
        </FormInput>
        <FormInput name="mistakesProbability" label={tr("Chance (%)", "הסתברות (%)", "Πιθανότητα (%)")}>
          <Input type="number" min={0} max={100} />
        </FormInput>
      </div>}
    </div>
  );
}

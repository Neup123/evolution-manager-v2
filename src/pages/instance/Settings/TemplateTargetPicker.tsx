import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Button } from "@evoapi/design-system/button";
import { filterTemplateTargets, targetDisplayLabel, type TemplateTargetOption, type TemplateTargetScope } from "@/lib/template-targets";

export function TemplateTargetPicker({ scope, value, onChange, options, loading, failed }: {
  scope: TemplateTargetScope;
  value: string;
  onChange: (value: string) => void;
  options: TemplateTargetOption[];
  loading: boolean;
  failed: boolean;
}) {
  const { i18n } = useTranslation();
  const locale = i18n.language.split("-")[0];
  const tr = (en: string, he: string, el: string) => locale === "he" ? he : locale === "el" ? el : en;
  const group = scope === "group";
  const choose = group
    ? tr("Choose group", "בחירת קבוצה", "Επιλέξτε ομάδα")
    : tr("Choose contact", "בחירת איש קשר", "Επιλέξτε επαφή");
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState(false);
  const filtered = filterTemplateTargets(options, scope, query);
  const selectedHidden = value && !filtered.some(option => option.id === value);
  return (
    <div className="space-y-2">
      {manual ? (
        <Input className="min-h-11" dir="ltr" aria-label={group ? tr("Group ID", "מזהה קבוצה", "Αναγνωριστικό ομάδας") : tr("Contact ID", "מזהה איש קשר", "Αναγνωριστικό επαφής")} value={value} onChange={event => onChange(event.target.value)} placeholder={scope === "group" ? "120363…@g.us" : "…@s.whatsapp.net or …@lid"} />
      ) : (
        <>
          <Input type="search" className="min-h-11" aria-label={group ? tr("Search saved groups", "חיפוש קבוצות שמורות", "Αναζήτηση αποθηκευμένων ομάδων") : tr("Search saved contacts", "חיפוש אנשי קשר שמורים", "Αναζήτηση αποθηκευμένων επαφών")} value={query} onChange={event => setQuery(event.target.value)} placeholder={group ? tr("Search by group name or ID", "חיפוש לפי שם קבוצה או מזהה", "Αναζήτηση με όνομα ή αναγνωριστικό ομάδας") : tr("Search by name or phone", "חיפוש לפי שם או טלפון", "Αναζήτηση με όνομα ή τηλέφωνο")} />
          <select aria-label={choose} className="min-h-11 w-full rounded-md border bg-background px-3" value={value} onChange={event => onChange(event.target.value)}>
            <option value="">{loading ? tr("Loading saved contacts…", "טוען רשומות שמורות…", "Φόρτωση αποθηκευμένων εγγραφών…") : choose}</option>
            {selectedHidden && <option value={value}>{targetDisplayLabel(value, options)}</option>}
            {filtered.map(option => <option key={option.id} value={option.id}>{targetDisplayLabel(option.id, options)}</option>)}
          </select>
          {failed ? <p role="status" className="text-xs text-muted-foreground">{tr("Saved contacts could not be loaded. Enter a known ID manually.", "לא ניתן לטעון רשומות שמורות. הזינו מזהה ידוע ידנית.", "Δεν φορτώθηκαν οι αποθηκευμένες εγγραφές. Εισαγάγετε γνωστό αναγνωριστικό με το χέρι.")}</p> :
            !loading && filtered.length === 0 && <p role="status" className="text-xs text-muted-foreground">{group ? tr("No matching saved groups. Try another search or enter a known ID.", "לא נמצאו קבוצות שמורות מתאימות. נסו חיפוש אחר או הזינו מזהה ידוע.", "Δεν βρέθηκαν αντίστοιχες αποθηκευμένες ομάδες. Δοκιμάστε άλλη αναζήτηση ή εισαγάγετε γνωστό αναγνωριστικό.") : tr("No matching saved contacts. Try another search or enter a known ID.", "לא נמצאו אנשי קשר שמורים מתאימים. נסו חיפוש אחר או הזינו מזהה ידוע.", "Δεν βρέθηκαν αντίστοιχες αποθηκευμένες επαφές. Δοκιμάστε άλλη αναζήτηση ή εισαγάγετε γνωστό αναγνωριστικό.")}</p>}
        </>
      )}
      <Button type="button" size="sm" className="min-h-11" variant="ghost" onClick={() => setManual(!manual)}>{manual ? (group ? tr("Choose from saved groups", "בחירה מקבוצות שמורות", "Επιλογή από αποθηκευμένες ομάδες") : tr("Choose from saved contacts", "בחירה מאנשי קשר שמורים", "Επιλογή από αποθηκευμένες επαφές")) : tr("Enter ID manually", "הזנת מזהה ידנית", "Χειροκίνητη εισαγωγή αναγνωριστικού")}</Button>
    </div>
  );
}

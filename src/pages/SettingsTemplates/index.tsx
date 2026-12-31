import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatCampaignDateTime } from "../Campaigns/campaign-date";
import { toast } from "react-toastify";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@evoapi/design-system/button";
import { BaseHeader } from "@/components/base-header";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SettingsTemplate, useManageSettingsTemplates, useSettingsTemplates, useTemplateCacheMethods, useTemplateTargetOptions } from "@/lib/queries/settingsTemplates";
import { SettingsTemplateForm } from "./SettingsTemplateForm";
import { useFetchInstances } from "@/lib/queries/instance/fetchInstances";

export default function SettingsTemplates() {
  const { i18n } = useTranslation();
  const language = i18n.language.split("-")[0];
  const tr = (en: string, he: string, el: string) => language === "he" ? he : language === "el" ? el : en;
  const { data = [], isLoading } = useSettingsTemplates();
  const actions = useManageSettingsTemplates();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<SettingsTemplate | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const { data: instances = [] } = useFetchInstances({ enabled: open });
  const source = instances.find(instance => instance.id === sourceId) ?? (instances.length === 1 ? instances[0] : undefined);
  const targets = useTemplateTargetOptions(open ? source?.id : undefined, open ? source?.name : undefined);
  const cacheMethods = useTemplateCacheMethods(open ? source?.name : undefined);
  const shown = useMemo(() => data.filter((x) => x.name.toLowerCase().includes(query.toLowerCase())), [data, query]);
  const dialogOpener = useRef<HTMLButtonElement | null>(null);
  const begin = (opener: HTMLButtonElement, item?: SettingsTemplate) => {
    dialogOpener.current = opener;
    setEditing(item ?? null);
    setOpen(true);
  };
  const save = async (value: { name: string; settings: SettingsTemplate["settings"]; settingsChanged: boolean }) => {
    try {
      setBusy(true);
      if (editing) await actions.edit({ templateId: editing.id, name: value.name, ...(value.settingsChanged ? { settings: value.settings } : {}) });
      else await actions.create({ name: value.name, settings: value.settings });
      toast.success(editing ? tr("Template updated", "התבנית עודכנה", "Το πρότυπο ενημερώθηκε") : tr("Template created", "התבנית נוצרה", "Το πρότυπο δημιουργήθηκε"));
      setOpen(false);
    } catch {
      toast.error(tr("Could not save template", "לא ניתן לשמור את התבנית", "Δεν ήταν δυνατή η αποθήκευση του προτύπου"));
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (item: SettingsTemplate) => {
    const next = window.prompt(tr("Name for the duplicate", "שם לתבנית המשוכפלת", "Όνομα αντιγράφου"), item.name + " " + tr("copy", "עותק", "αντίγραφο"));
    if (!next) return;
    try {
      await actions.duplicate({ templateId: item.id, name: next });
      toast.success(tr("Template duplicated", "התבנית שוכפלה", "Το πρότυπο αντιγράφηκε"));
    } catch {
      toast.error(tr("Could not duplicate", "לא ניתן לשכפל את התבנית", "Δεν ήταν δυνατή η αντιγραφή"));
    }
  };
  const remove = async (item: SettingsTemplate) => {
    if (!window.confirm(tr("Delete this template? Its assignments will be removed.", "למחוק את התבנית? השיוכים שלה יוסרו.", "Να διαγραφεί το πρότυπο; Οι αναθέσεις του θα αφαιρεθούν.") + " " + item.name)) return;
    try {
      await actions.remove(item.id);
      toast.success(tr("Template deleted", "התבנית נמחקה", "Το πρότυπο διαγράφηκε"));
    } catch {
      toast.error(tr("Could not delete", "לא ניתן למחוק את התבנית", "Δεν ήταν δυνατή η διαγραφή"));
    }
  };
  return (
    <div className="flex h-full flex-col" dir={i18n.dir()}>
      <BaseHeader
        title={tr("Settings templates", "תבניות הגדרות", "Πρότυπα ρυθμίσεων")}
        subtitle={tr("Live shared cache and Automation Safety policies. Edits apply to every assignment.", "מדיניות מטמון ובטיחות אוטומציה משותפת. שינויים חלים על כל השיוכים.", "Κοινές πολιτικές cache και ασφάλειας αυτοματισμών. Οι αλλαγές εφαρμόζονται σε κάθε ανάθεση.")}
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder={tr("Search templates", "חיפוש תבניות", "Αναζήτηση προτύπων")}
        primaryAction={{ label: tr("New template", "תבנית חדשה", "Νέο πρότυπο"), className: "min-h-11", icon: <Plus className="h-4 w-4" />, onClick: (event) => begin(event.currentTarget) }}
      />
      <div className="mb-5 rounded-md border bg-muted/30 p-4 text-sm">
        {tr("Precedence: request override, matching group or contact, number default, then existing settings. Assign templates from the number’s Settings page.", "סדר עדיפות: הגדרת הבקשה, קבוצה או איש קשר תואמים, ברירת המחדל של המספר, ואז ההגדרות הקיימות. את התבניות משייכים בהגדרות המספר.", "Σειρά προτεραιότητας: αίτημα, αντίστοιχη ομάδα ή επαφή, προεπιλογή αριθμού και έπειτα υπάρχουσες ρυθμίσεις. Αναθέστε τα πρότυπα από τις ρυθμίσεις του αριθμού.")}
      </div>
      {isLoading ? (
        <p>{tr("Loading…", "טוען…", "Φόρτωση…")}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((item) => (
            <article key={item.id} className="rounded-lg border bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{item.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {item.bindings?.length ?? 0} {tr("assignments", "שיוכים", "αναθέσεις")} · {tr("Updated", "עודכן", "Ενημερώθηκε")} <time dateTime={item.updatedAt}><bdi>{formatCampaignDateTime(item.updatedAt, i18n.language)}</bdi></time>
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="icon" className="min-h-11 min-w-11" variant="ghost" onClick={(event) => begin(event.currentTarget, item)} aria-label={tr("Edit", "עריכה", "Επεξεργασία")}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon" className="min-h-11 min-w-11" variant="ghost" onClick={() => duplicate(item)} aria-label={tr("Duplicate", "שכפול", "Αντιγραφή")}>
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button size="icon" className="min-h-11 min-w-11" variant="ghost" onClick={() => remove(item)} aria-label={tr("Delete", "מחיקה", "Διαγραφή")}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
              <dl className="mt-4 space-y-1 text-sm">
                <div className="flex justify-between gap-2"><dt>{tr("Cached data", "נתונים במטמון", "Δεδομένα σε cache")}</dt><dd>{item.settings.localReadTtlSeconds ?? tr("Instance default", "ברירת המחדל של המספר", "Προεπιλογή αριθμού")}{item.settings.localReadTtlSeconds != null ? " s" : ""}</dd></div>
                <div className="flex justify-between gap-2"><dt>{tr("Sending safety", "בטיחות שליחה", "Ασφάλεια αποστολής")}</dt><dd>{item.settings.automationSafety == null ? tr("Instance default", "ברירת המחדל של המספר", "Προεπιλογή αριθμού") : tr("Configured", "הוגדר", "Ρυθμισμένο")}</dd></div>
                <div className="flex justify-between gap-2"><dt>{tr("Custom cache rules", "כללי מטמון מותאמים", "Προσαρμοσμένοι κανόνες cache")}</dt><dd>{Object.keys(item.settings.localReadTtlOverrides ?? {}).length}</dd></div>
              </dl>
              <a className="mt-3 inline-flex min-h-11 items-center text-sm underline" href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(item.settings, null, 2))} download="settings-template.json">{tr("Download advanced configuration (JSON)", "הורדת הגדרות מתקדמות (JSON)", "Λήψη σύνθετων ρυθμίσεων (JSON)")}</a>
            </article>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onCloseAutoFocus={event => { if (dialogOpener.current?.isConnected) { event.preventDefault(); dialogOpener.current.focus({ preventScroll: true }); } }} dir={i18n.dir()} lang={i18n.language} closeLabel={tr("Close", "סגירה", "Κλείσιμο")} className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-clip p-0 sm:max-w-5xl [&_[data-slot=dialog-close]]:min-h-12 [&_[data-slot=dialog-close]]:min-w-12 [&_[data-slot=dialog-close]]:grid [&_[data-slot=dialog-close]]:place-items-center">
          <DialogHeader className="min-h-20 shrink-0 border-b px-4 py-4 pe-20 text-start sm:px-6 sm:pe-20 sm:text-start">
            <DialogTitle>{editing ? tr("Edit template", "עריכת תבנית", "Επεξεργασία προτύπου") : tr("New template", "תבנית חדשה", "Νέο πρότυπο")}</DialogTitle>
            <DialogDescription>{tr("Configure shared local cache and Automation Safety settings visually.", "הגדירו את המטמון המקומי ואת מדיניות הבטיחות המשותפת.", "Ορίστε την κοινή τοπική cache και την πολιτική ασφάλειας αυτοματισμών.")}</DialogDescription>
          </DialogHeader>
          <div data-slot="settings-template-scroll" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <SettingsTemplateForm template={editing} busy={busy} onCancel={() => setOpen(false)} onSave={save}
              lookup={{
                instances: instances.map(instance => ({ id: instance.id, name: instance.profileName ? instance.profileName + " (" + instance.name + ")" : instance.name })),
                instanceId: source?.id ?? "", onInstanceChange: setSourceId,
                targets: targets.data ?? [], loading: targets.isLoading, failed: targets.isError,
                methods: cacheMethods.data ?? [],
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

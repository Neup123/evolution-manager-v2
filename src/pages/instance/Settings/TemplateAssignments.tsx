import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import { TemplateTargetPicker } from "./TemplateTargetPicker";
import { targetDisplayLabel, targetScope } from "@/lib/template-targets";
import type { Instance } from "@/types/evolution.types";
import { useInstance } from "@/contexts/InstanceContext";
import { useManageSettingsTemplates, useSettingsTemplates, useTemplateBindings, useTemplateTargetOptions } from "@/lib/queries/settingsTemplates";
import { toast } from "react-toastify";
import { getProvider } from "@/lib/queries/token";
import { Link } from "react-router-dom";

export function TemplateAssignments() {
  const { instance } = useInstance();
  if (getProvider() !== "api" || !instance) return null;
  return <InstanceTemplateAssignments key={instance.id} instance={instance} />;
}

function InstanceTemplateAssignments({ instance }: { instance: Instance }) {
  const { i18n } = useTranslation();
  const language = i18n.language.toLowerCase().split("-")[0];
  const tr = (en: string, he: string, el: string) => language === "he" ? he : language === "el" ? el : en;
  const title = tr("Settings template assignments", "שיוכי תבניות הגדרות", "Αναθέσεις προτύπων ρυθμίσεων");
  const scopeLabel = (scope: "instance" | "group" | "contact") => scope === "instance" ? tr("Instance default", "ברירת המחדל של המספר", "Προεπιλογή αριθμού") : scope === "group" ? tr("Group", "קבוצה", "Ομάδα") : tr("Contact", "איש קשר", "Επαφή");
  const { data: templates = [] } = useSettingsTemplates();
  const { data: bindings = [], refetch } = useTemplateBindings(instance.name);
  const saved = useTemplateTargetOptions(instance.id, instance.name);
  const options = saved.data ?? [];
  const actions = useManageSettingsTemplates();
  const [templateId, setTemplateId] = useState("");
  const [scope, setScope] = useState<"instance" | "group" | "contact">("instance");
  const [target, setTarget] = useState("");
  const assign = async () => {
    if (!templateId || (scope !== "instance" && targetScope(target) !== scope)) return;
    try {
      await actions.assign({ instanceName: instance.name, templateId, scope, target: scope === "instance" ? undefined : target.trim().toLowerCase() });
      await refetch();
      toast.success(tr("Template assigned", "התבנית שויכה", "Το πρότυπο ανατέθηκε"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr("Assignment failed", "השיוך נכשל", "Η ανάθεση απέτυχε"));
    }
  };
  const unassign = async (binding: (typeof bindings)[number]) => {
    try {
      await actions.unassign({ instanceName: instance.name, scope: binding.scope, target: binding.target || undefined });
      await refetch();
      toast.success(tr("Assignment removed", "השיוך הוסר", "Η ανάθεση καταργήθηκε"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr("Could not remove assignment", "לא ניתן להסיר את השיוך", "Δεν ήταν δυνατή η κατάργηση της ανάθεσης"));
    }
  };
  return (
    <section aria-label={title} className="space-y-4 rounded-md border p-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="min-w-0 break-words font-medium">{title}</h4>
          <Link className="inline-flex min-h-11 items-center text-sm text-primary hover:underline" to="/manager/settings-templates">
            {tr("Manage templates", "ניהול תבניות", "Διαχείριση προτύπων")}
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">{tr("A request override takes precedence over an exact group or contact, then the instance default. Template edits apply to all assignments.", "הגדרת הבקשה קודמת לשיוך לקבוצה או לאיש קשר מסוימים, ואחריהם ברירת המחדל של המספר. שינויים בתבנית חלים על כל השיוכים.", "Η ρύθμιση ανά αίτημα προηγείται της συγκεκριμένης ομάδας ή επαφής και έπειτα της προεπιλογής αριθμού. Οι αλλαγές προτύπου ισχύουν για όλες τις αναθέσεις.")}</p>
      </div>
      <div className="grid items-start gap-3 md:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm">
          {tr("Settings template", "תבנית הגדרות", "Πρότυπο ρυθμίσεων")}
          <select aria-label={tr("Settings template", "תבנית הגדרות", "Πρότυπο ρυθμίσεων")} className="min-h-11 w-full rounded-md border bg-background px-3" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            <option value="">{tr("Choose template", "בחירת תבנית", "Επιλέξτε πρότυπο")}</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          {tr("Assignment scope", "סוג השיוך", "Πεδίο ανάθεσης")}
          <select aria-label={tr("Assignment scope", "סוג השיוך", "Πεδίο ανάθεσης")} className="min-h-11 w-full rounded-md border bg-background px-3" value={scope} onChange={(e) => { setScope(e.target.value as typeof scope); setTarget(""); }}>
            <option value="instance">{scopeLabel("instance")}</option>
            <option value="group">{scopeLabel("group")}</option>
            <option value="contact">{scopeLabel("contact")}</option>
          </select>
        </label>
        {scope === "instance" ? <div /> : <TemplateTargetPicker key={scope} scope={scope} value={target} onChange={setTarget} options={options} loading={saved.isLoading} failed={saved.isError} />}
      </div>
      <Button type="button" className="min-h-11" onClick={assign} disabled={!templateId || (scope !== "instance" && targetScope(target) !== scope)}>
        {tr("Assign template", "שיוך תבנית", "Ανάθεση προτύπου")}
      </Button>
      <div className="space-y-2">
        {bindings.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted p-3 text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <strong><bdi>{b.Template?.name ?? b.templateId}</bdi></strong> · {scopeLabel(b.scope)}
              {b.target && <> · <bdi title={b.target}>{targetDisplayLabel(b.target, options)}</bdi></>}
            </span>
            <Button type="button" className="min-h-11" size="sm" variant="outline" onClick={() => unassign(b)}>
              {tr("Unassign", "הסרת שיוך", "Κατάργηση ανάθεσης")}
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

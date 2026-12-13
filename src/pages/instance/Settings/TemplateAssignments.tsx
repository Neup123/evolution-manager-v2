import { useState } from "react";
import { Button } from "@evoapi/design-system/button";
import { TemplateTargetPicker } from "./TemplateTargetPicker";
import { targetLabel, targetScope } from "@/lib/template-targets";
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
      toast.success("Template assigned");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Assignment failed");
    }
  };
  const unassign = async (binding: (typeof bindings)[number]) => {
    try {
      await actions.unassign({ instanceName: instance.name, scope: binding.scope, target: binding.target || undefined });
      await refetch();
      toast.success("Assignment removed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove assignment");
    }
  };
  return (
    <div className="space-y-4 rounded-md border p-4">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h4 className="font-medium">Settings template assignments</h4>
          <Link className="text-sm text-primary hover:underline" to="/manager/settings-templates">
            Manage templates
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">Instance default &lt; exact group/contact &lt; per-request override. Template edits propagate live.</p>
      </div>
      <div className="grid items-start gap-3 md:grid-cols-3">
        <select aria-label="Settings template" className="h-10 rounded-md border bg-background px-3" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          <option value="">Choose template</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select aria-label="Assignment scope" className="h-10 rounded-md border bg-background px-3" value={scope} onChange={(e) => { setScope(e.target.value as typeof scope); setTarget(""); }}>
          <option value="instance">Instance default</option>
          <option value="group">Group</option>
          <option value="contact">Contact</option>
        </select>
        {scope === "instance" ? <div /> : <TemplateTargetPicker key={scope} scope={scope} value={target} onChange={setTarget} options={options} loading={saved.isLoading} failed={saved.isError} />}
      </div>
      <Button type="button" onClick={assign} disabled={!templateId || (scope !== "instance" && targetScope(target) !== scope)}>
        Assign template
      </Button>
      <div className="space-y-2">
        {bindings.map((b) => (
          <div key={b.id} className="flex items-center justify-between rounded bg-muted p-3 text-sm">
            <span>
              <strong>{b.Template?.name ?? b.templateId}</strong> · {b.scope}
              {b.target && <> · <span title={b.target}>{options.find(option => option.id === b.target.toLowerCase())?.label ?? targetLabel(b.target)} <span className="text-xs text-muted-foreground">({b.target})</span></span></>}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => unassign(b)}>
              Unassign
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useId, useState } from "react";
import { Button } from "@evoapi/design-system/button";
import { Input } from "@/components/ui/input";
import { TemplateTargetPicker } from "../instance/Settings/TemplateTargetPicker";
import { targetDisplayLabel, targetScope, type TemplateTargetOption, type TemplateTargetScope } from "@/lib/template-targets";

export type TemplateLookup = {
  instances: { id: string; name: string }[];
  instanceId: string;
  onInstanceChange: (id: string) => void;
  targets: TemplateTargetOption[];
  loading: boolean;
  failed: boolean;
  methods: string[];
};

export function RecipientListField({ label, value, onChange, lookup }: {
  label: string; value: string; onChange: (value: string) => void; lookup?: TemplateLookup;
}) {
  const [scope, setScope] = useState<TemplateTargetScope>("contact");
  const [selected, setSelected] = useState("");
  const id = useId();
  const recipients = [...new Set(value.split(/[\n,]/).map(item => item.trim()).filter(Boolean))];
  const add = () => {
    const target = selected.trim().toLowerCase();
    if (targetScope(target) !== scope || recipients.includes(target)) return;
    onChange([...recipients, target].join("\n"));
    setSelected("");
  };
  return <fieldset className="space-y-2 rounded-md border p-3">
    <legend className="px-1 text-sm font-medium">{label}</legend>
    {recipients.length === 0 && <p className="text-sm text-muted-foreground">No recipients selected.</p>}
    {recipients.map(recipient => <div key={recipient} className="flex items-center justify-between gap-2 rounded bg-muted p-2 text-sm">
      <span className="break-all" title={recipient}>{targetDisplayLabel(recipient, lookup?.targets ?? [])}</span>
      <Button type="button" variant="ghost" size="sm" onClick={() => onChange(recipients.filter(item => item !== recipient).join("\n"))} aria-label={"Remove " + recipient}>Remove</Button>
    </div>)}
    {lookup?.instanceId ? <>
      <label htmlFor={id} className="text-xs text-muted-foreground">Recipient type</label>
      <select id={id} value={scope} onChange={event => { setScope(event.target.value as TemplateTargetScope); setSelected(""); }} className="h-10 w-full rounded-md border bg-background px-3">
        <option value="contact">Contact</option><option value="group">Group</option>
      </select>
      <TemplateTargetPicker key={lookup.instanceId + ":" + scope} scope={scope} value={selected} onChange={setSelected} options={lookup.targets} loading={lookup.loading} failed={lookup.failed} />
      <Button type="button" variant="outline" size="sm" disabled={targetScope(selected) !== scope || recipients.includes(selected.trim().toLowerCase())} onClick={add}>Add recipient</Button>
    </> : <p className="text-xs text-muted-foreground">Choose a lookup instance above to find names, or use the advanced ID editor.</p>}
  </fieldset>;
}

export function CacheOverridesField({ value, onChange, methods }: { value: string; onChange: (value: string) => void; methods: string[] }) {
  const [method, setMethod] = useState("");
  const [seconds, setSeconds] = useState("300");
  let entries: [string, number][] = [];
  let valid = true;
  try {
    const data = JSON.parse(value || "{}");
    valid = !!data && typeof data === "object" && !Array.isArray(data) && Object.values(data).every(n => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 2592000);
    if (valid) entries = Object.entries(data) as [string, number][];
  } catch { valid = false; }
  const available = methods.filter(item => !entries.some(([name]) => name === item));
  const duration = Number(seconds);
  const label = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\./g, " · ");
  return <fieldset className="space-y-2 rounded-md border p-3">
    <legend className="px-1 text-sm font-medium">Custom cache times</legend>
    {!valid ? <p role="alert" className="text-sm">Fix the JSON in Advanced before editing these rules.</p> : <>
      {entries.length === 0 && <p className="text-sm text-muted-foreground">All operations use the default cache time.</p>}
      {entries.map(([name, time]) => <div key={name} className="flex items-center justify-between gap-2 text-sm">
        <span title={name}>{label(name)} · {time} s</span>
        <Button type="button" variant="ghost" size="sm" aria-label={"Remove " + name} onClick={() => onChange(JSON.stringify(Object.fromEntries(entries.filter(([key]) => key !== name)), null, 2))}>Remove</Button>
      </div>)}
      <select aria-label="Cached operation" className="h-10 w-full rounded-md border bg-background px-3" value={method} onChange={event => setMethod(event.target.value)}>
        <option value="">Choose operation</option>
        {available.map(name => <option key={name} value={name}>{label(name)}</option>)}
      </select>
      <div className="flex gap-2"><Input type="number" aria-label="Cache time in seconds" min={0} max={2592000} value={seconds} onChange={event => setSeconds(event.target.value)} />
        <Button type="button" variant="outline" disabled={!available.includes(method) || !seconds.trim() || !Number.isInteger(duration) || duration < 0 || duration > 2592000} onClick={() => {
          onChange(JSON.stringify(Object.fromEntries([...entries, [method, duration]]), null, 2));
          setMethod("");
        }}>Add rule</Button>
      </div>
      {methods.length === 0 && <p className="text-xs text-muted-foreground">Choose a lookup instance to load its supported operations. Advanced JSON remains available.</p>}
    </>}
  </fieldset>;
}

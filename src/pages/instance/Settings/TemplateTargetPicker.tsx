import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@evoapi/design-system/button";
import { filterTemplateTargets, targetLabel, type TemplateTargetOption, type TemplateTargetScope } from "@/lib/template-targets";

export function TemplateTargetPicker({ scope, value, onChange, options, loading, failed }: {
  scope: TemplateTargetScope;
  value: string;
  onChange: (value: string) => void;
  options: TemplateTargetOption[];
  loading: boolean;
  failed: boolean;
}) {
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState(false);
  const filtered = filterTemplateTargets(options, scope, query);
  const selected = options.find(option => option.id === value);
  const selectedHidden = value && !filtered.some(option => option.id === value);
  return (
    <div className="space-y-2">
      {manual ? (
        <Input aria-label={scope === "group" ? "Group ID" : "Contact ID"} value={value} onChange={event => onChange(event.target.value)} placeholder={scope === "group" ? "120363…@g.us" : "…@s.whatsapp.net or …@lid"} />
      ) : (
        <>
          <Input type="search" aria-label={scope === "group" ? "Search saved groups" : "Search saved contacts"} value={query} onChange={event => setQuery(event.target.value)} placeholder={scope === "group" ? "Search by group name or ID" : "Search by name or phone"} />
          <select aria-label={scope === "group" ? "Choose group" : "Choose contact"} className="h-10 w-full rounded-md border bg-background px-3" value={value} onChange={event => onChange(event.target.value)}>
            <option value="">{loading ? "Loading saved contacts…" : "Choose " + scope}</option>
            {selectedHidden && <option value={value}>{selected?.label ?? targetLabel(value)} · {value}</option>}
            {filtered.map(option => <option key={option.id} value={option.id}>{option.label} · {option.id}</option>)}
          </select>
          {failed ? <p role="status" className="text-xs text-muted-foreground">Saved contacts could not be loaded. Enter a known ID manually.</p> :
            !loading && filtered.length === 0 && <p role="status" className="text-xs text-muted-foreground">No matching saved {scope === "group" ? "groups" : "contacts"}. Try another search or enter a known ID.</p>}
        </>
      )}
      <Button type="button" size="sm" variant="ghost" onClick={() => setManual(!manual)}>{manual ? "Choose from saved contacts" : "Enter ID manually"}</Button>
    </div>
  );
}

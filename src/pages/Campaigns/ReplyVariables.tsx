import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { campaignContactFields, discoverVariableFields } from "@/lib/queries/campaigns";

export function ReplyVariables({instanceName,phone,onInsert,disabled}:{instanceName?:string;phone:string;onInsert:(value:string)=>void;disabled:boolean}) {
  const [open,setOpen]=useState(false);
  const [choice,setChoice]=useState("");
  const [customName,setCustomName]=useState("");
  const [value,setValue]=useState("");
  const fields=useQuery({queryKey:["campaign-variable-fields"],queryFn:discoverVariableFields,enabled:open,retry:false});
  const contact=useQuery({queryKey:["campaign-variable-contact",instanceName,phone],queryFn:()=>campaignContactFields(instanceName!,phone),enabled:open&&!!instanceName,retry:false});
  const selected=fields.data?.find(field=>field.name===choice);
  const raw=selected?.model==="Contact"?contact.data?.[selected.field]:undefined;
  const saved=typeof raw==="string"||typeof raw==="number"||typeof raw==="boolean"?String(raw):"";
  const resolved=value||saved;
  const validName=/^[\w.-]+$/.test(customName.trim())&&!customName.trim().split(".").some(part=>["__proto__","prototype","constructor"].includes(part));
  const valid=choice==="new"?validName:!!selected;
  return <details className="rounded border p-2 text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer">Insert a variable value</summary>
    <div className="mt-2 space-y-2">
      <p className="text-xs text-muted-foreground">Values are inserted into the reply for review; replies do not resolve placeholders automatically. API-supplied recipient variables are not available from the current read API.</p>
      {fields.isFetching?<p role="status">Loading database fields…</p>:fields.isError?<p role="status">Database field catalog unavailable. You can enter a custom value.</p>:null}
      <label className="grid gap-1">Variable<select aria-label="Variable" className="rounded border bg-background p-2" value={choice} disabled={disabled} onChange={e=>{setChoice(e.target.value);setValue("");}}>
        <option value="">Choose a variable</option>
        <optgroup label="Database fields">{fields.data?.map(field=><option key={field.name} value={field.name}>{field.name}</option>)}</optgroup>
        <option value="new">New custom variable</option>
      </select></label>
      {choice==="new"&&<label className="grid gap-1">Variable name<input className="rounded border bg-background p-2" value={customName} disabled={disabled} onChange={e=>setCustomName(e.target.value)}/></label>}
      {!!selected&&(contact.isFetching?<p role="status">Loading contact value…</p>:selected.model!=="Contact"?<p>Value unavailable from the contact lookup; enter a value below.</p>:contact.isError||!instanceName?<p>Contact value unavailable; enter a value below.</p>:saved?<p>Saved contact value: <bdi dir="auto">{saved}</bdi></p>:<p>No saved contact value; enter a value below.</p>)}
      {!!choice&&<label className="grid gap-1">Value to insert<input className="rounded border bg-background p-2" dir="auto" value={value} placeholder={saved||"Enter a value"} disabled={disabled} onChange={e=>setValue(e.target.value)}/></label>}
      <Button type="button" variant="outline" disabled={disabled||!valid||!resolved.trim()} onClick={()=>{onInsert(resolved);setValue("");}}>Insert value</Button>
    </div>
  </details>;
}

import { useTranslation } from "react-i18next";
import { variableLabel, variableExample, recipientVariables, advancedVariables, variableText, type VariableKey } from "./variable-catalog";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { campaignContactFields, discoverVariableFields } from "@/lib/queries/campaigns";

export function ReplyVariables({instanceName,phone,onInsert,disabled}:{instanceName?:string;phone:string;onInsert:(value:string)=>void;disabled:boolean}) {
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>variableText(i18n.language,en,he,el);
  const [open,setOpen]=useState(false);
  const [choice,setChoice]=useState("");
  const [value,setValue]=useState("");
  const fields=useQuery({queryKey:["campaign-variable-fields"],queryFn:discoverVariableFields,enabled:open,retry:false});
  const contact=useQuery({queryKey:["campaign-variable-contact",instanceName,phone],queryFn:()=>campaignContactFields(instanceName!,phone),enabled:open&&!!instanceName,retry:false});
  const selected=fields.data?.find(field=>field.name===choice);
  const pushName=typeof contact.data?.pushName==="string"?contact.data.pushName.trim():"";
  const raw=choice==="recipient.phone"?phone:choice==="recipient.firstName"?(pushName&&!/^\p{N}+$/u.test(pushName)?pushName.split(/\s+/u)[0]:""):selected?.model==="Contact"?contact.data?.[selected.field]:undefined;
  const saved=typeof raw==="string"||typeof raw==="number"||typeof raw==="boolean"?String(raw):"";
  const resolved=value||saved;
  const valid=choice==="manual"||recipientVariables.includes(choice as VariableKey)||advancedVariables.includes(choice as VariableKey);
  return <details className="rounded border p-2 text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer">{tr("Insert a variable value","הוספת ערך משתנה","Εισαγωγή τιμής μεταβλητής")}</summary>
    <div className="mt-2 space-y-2">
      <p className="text-xs text-muted-foreground">Values are inserted into the reply for review; replies do not resolve placeholders automatically. API-supplied recipient variables are not available from the current read API.</p>
      {fields.isFetching?<p role="status">Loading database fields…</p>:fields.isError?<p role="status">Database field catalog unavailable. You can enter a custom value.</p>:fields.data?.length===0?<p role="status">No database fields available.</p>:null}
      <label className="grid gap-1">Variable<select aria-label="Variable" className="rounded border bg-background p-2" value={choice} disabled={disabled} onChange={e=>{setChoice(e.target.value);setValue("");}}>
        <option value="">{tr("Choose a variable","בחירת משתנה","Επιλέξτε μεταβλητή")}</option>{advancedVariables.includes(choice as VariableKey)&&<option hidden value={choice}>{variableLabel(choice as VariableKey,i18n.language)}</option>}
        <optgroup label={variableText(i18n.language,"Recipient","נמען","Παραλήπτης")}>{recipientVariables.map(key=><option key={key} value={key}>{variableLabel(key,i18n.language)} · {variableExample(key)}</option>)}</optgroup>
        <option value="manual">{variableText(i18n.language,"Enter a custom value","הזנת ערך מותאם","Εισαγωγή προσαρμοσμένης τιμής")}</option>
      </select></label>
      <details><summary>{variableText(i18n.language,"Advanced","מתקדם","Για προχωρημένους")}</summary>{advancedVariables.map(key=><Button key={key} type="button" variant="outline" onClick={()=>{setChoice(key);setValue("");}}>{variableLabel(key,i18n.language)} · {variableExample(key)}</Button>)}</details>
      {advancedVariables.includes(choice as VariableKey)&&!selected&&<p role="status">{tr("Value unavailable from this contact lookup; enter a value below.","הערך אינו זמין בחיפוש איש הקשר; יש להזין ערך.","Η τιμή δεν είναι διαθέσιμη από την αναζήτηση επαφής· εισάγετε τιμή.")}</p>}
      {!!selected&&(contact.isFetching?<p role="status">Loading contact value…</p>:selected.model!=="Contact"?<p>Value unavailable from the contact lookup; enter a value below.</p>:contact.isError||!instanceName?<p>Contact value unavailable; enter a value below.</p>:saved?<p>Saved contact value: <bdi dir="auto">{saved}</bdi></p>:<p>No saved contact value; enter a value below.</p>)}
      {!!choice&&<label className="grid gap-1">{tr("Value to insert","ערך להוספה","Τιμή προς εισαγωγή")}<input className="rounded border bg-background p-2" dir="auto" value={value} placeholder={saved||"Enter a value"} disabled={disabled} onChange={e=>setValue(e.target.value)}/></label>}
      <Button type="button" variant="outline" disabled={disabled||!valid||!resolved.trim()} onClick={()=>{onInsert(resolved);setValue("");}}>{tr("Insert value","הוספת ערך","Εισαγωγή τιμής")}</Button>
    </div>
  </details>;
}

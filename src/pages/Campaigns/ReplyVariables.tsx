import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";
import { useVariableCatalog, variableText, type VariableKey } from "./variable-catalog";

type ReplyContext={values:Record<string,string>;imported:Record<string,string>;timezoneKnown:boolean};
export function ReplyVariables({campaignId,phone,onInsert,disabled}:{campaignId:string;instanceName?:string;phone:string;onInsert:(value:string)=>void;disabled:boolean}) {
  const {recipientVariables,advancedVariables,variableLabel,variableExample,variableDefaultAllowed}=useVariableCatalog();
  const {i18n}=useTranslation(); const tr=(en:string,he:string,el:string)=>variableText(i18n.language,en,he,el);
  const [open,setOpen]=useState(false);const [choice,setChoice]=useState("");const [value,setValue]=useState("");
  const context=useQuery({queryKey:["campaign-reply-variables",campaignId,phone],enabled:open,retry:false,queryFn:async():Promise<ReplyContext>=>{const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(campaignId)+"/recipients/"+encodeURIComponent(phone)+"/reply-variables");if(!data||typeof data.values!=="object"||typeof data.imported!=="object"||typeof data.timezoneKnown!=="boolean")throw Error("Invalid reply context");return data;}});
  const imported=choice.startsWith("import:")?choice.slice(7):"";
  const saved=imported?context.data?.imported[imported]:context.data?.values[choice];
  const protectedChoice=!!choice&&choice!=="manual"&&!imported&&(choice==="recipient.lastWroteToUs"||!variableDefaultAllowed(choice));
  const resolved=protectedChoice?(typeof saved==="string"?saved:""):value||(typeof saved==="string"?saved:"");
  return <details className="rounded border p-2 text-sm" onToggle={e=>setOpen(e.currentTarget.open)}><summary className="min-h-11 cursor-pointer py-3">{tr("Insert a variable value","הוספת ערך משתנה","Εισαγωγή τιμής μεταβλητής")}</summary><div className="mt-2 space-y-2">
    <p>{tr("Values are inserted for review. Custom values come from the recipient import.","הערכים מוכנסים לבדיקה. ערכים מותאמים מגיעים מייבוא הנמענים.","Οι τιμές εισάγονται για έλεγχο. Οι προσαρμοσμένες τιμές προέρχονται από την εισαγωγή παραληπτών.")}</p>
    {context.isFetching&&<p role="status">{tr("Loading values…","טוען ערכים…","Φόρτωση τιμών…")}</p>}{context.isError&&<p role="alert">{tr("Values unavailable.","הערכים אינם זמינים.","Οι τιμές δεν είναι διαθέσιμες.")} <Button className="min-h-11 h-auto whitespace-normal" type="button" onClick={()=>context.refetch()}>{tr("Retry","נסה שוב","Επανάληψη")}</Button></p>}
    <label className="grid gap-1">{tr("Variable","משתנה","Μεταβλητή")}<select aria-label={tr("Variable","משתנה","Μεταβλητή")} className="min-h-11 min-w-0 w-full rounded border bg-background p-2" value={choice} disabled={disabled} onChange={e=>{setChoice(e.target.value);setValue("");}}><option value="">{tr("Choose a variable","בחירת משתנה","Επιλέξτε μεταβλητή")}</option>{advancedVariables.includes(choice as VariableKey)&&<option hidden value={choice}>{variableLabel(choice as VariableKey,i18n.language)}</option>}<optgroup label={tr("Recipient","נמען","Παραλήπτης")}>{recipientVariables.map(key=><option key={key} value={key}>{variableLabel(key,i18n.language)} · {variableExample(key,i18n.language)}</option>)}</optgroup><optgroup label={tr("Imported","מיובא","Εισαγόμενα")}>{Object.keys(context.data?.imported??{}).map(key=><option key={key} value={"import:"+key}>{key}</option>)}</optgroup><option value="manual">{tr("Enter a custom value","הזנת ערך מותאם","Εισαγωγή προσαρμοσμένης τιμής")}</option></select></label>
    <details><summary className="min-h-11 cursor-pointer py-3">{tr("Advanced","מתקדם","Για προχωρημένους")}</summary>{advancedVariables.map(key=><Button key={key} className="min-h-11 h-auto whitespace-normal" type="button" variant="outline" onClick={()=>{setChoice(key);setValue("");}}>{variableLabel(key,i18n.language)} · {variableExample(key,i18n.language)}</Button>)}</details>
    {choice==="recipient.lastWroteToUs"&&context.data&&!context.data.timezoneKnown&&<p role="status">{tr("Unavailable: recipient time zone is unknown.","לא זמין: אזור הזמן של הנמען אינו ידוע.","Μη διαθέσιμο: η ζώνη ώρας του παραλήπτη είναι άγνωστη.")}</p>}
    {!!choice&&choice!=="manual"&&(saved?<p>{tr("Saved value","ערך שמור","Αποθηκευμένη τιμή")}: <bdi dir="auto">{saved}</bdi></p>:<p>{tr("No saved value.","אין ערך שמור.","Δεν υπάρχει αποθηκευμένη τιμή.")}</p>)}
    {!!choice&&<label className="grid gap-1">{tr("Value to insert","ערך להוספה","Τιμή προς εισαγωγή")}<input className="min-h-11 min-w-0 w-full rounded border bg-background p-2" dir="auto" value={value} placeholder={saved||(choice==="recipient.lastWroteToUs"?tr("Unavailable","לא זמין","Μη διαθέσιμο"):tr("Enter a value","הזנת ערך","Εισαγάγετε τιμή"))} disabled={disabled||protectedChoice} onChange={e=>setValue(e.target.value)}/></label>}
    {protectedChoice&&<p className="text-sm text-muted-foreground">{tr("Server value. To write different text, choose a custom value or edit the reply.","ערך מהשרת. לטקסט אחר יש לבחור ערך מותאם או לערוך את התשובה.","Τιμή διακομιστή. Για διαφορετικό κείμενο, επιλέξτε προσαρμοσμένη τιμή ή επεξεργαστείτε την απάντηση.")}</p>}
    <Button className="min-h-11 h-auto whitespace-normal" type="button" variant="outline" disabled={disabled||!choice||!resolved.trim()} onClick={()=>{onInsert(resolved);setValue("");}}>{tr("Insert value","הוספת ערך","Εισαγωγή τιμής")}</Button>
  </div></details>;
}

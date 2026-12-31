import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import { useVariableCatalog, variableText, type VariableKey } from "./variable-catalog";

const field = "min-h-11 min-w-0 rounded border bg-background p-2 text-sm";

type CampaignVariableField = { key: string; label: string };
export type VariableCatalog = { available: false } | { available: true; fields: readonly CampaignVariableField[] };
export type CampaignTemplateDraft = { text: string; variableDefaults: Record<string, string> };
export function CampaignVariablePicker({catalog,draft,onInsert,allowDefaultEdit=true}:{catalog:VariableCatalog;draft:CampaignTemplateDraft;onInsert:(key:string,fallback?:string)=>void;allowDefaultEdit?:boolean}) {
  const { i18n } = useTranslation();
  const {advancedVariables,variableLabel,customNameAllowed,variableDefaultAllowed}=useVariableCatalog();
  const locale = i18n.language.toLowerCase().split("-")[0];
  const tr = (en:string,he:string,el:string) => variableText(locale,en,he,el);
  const [choice,setChoice]=useState("new");
  const [name,setName]=useState("");
  const [fallback,setFallback]=useState("");
  const fields=catalog.available?catalog.fields:[];
  const key=choice==="new"?name.trim():choice.slice(6);
  const canDefault=choice==="new"||variableDefaultAllowed(key);
  const valid=choice==="new"?customNameAllowed(key):fields.some(item=>item.key===key);
  function insert(){
    if(!valid)return;
    onInsert(key,allowDefaultEdit&&canDefault?fallback:undefined);
    setName("");setFallback("");
  }
  return <section aria-label={tr("Campaign variables","משתני קמפיין","Μεταβλητές καμπάνιας")} className="max-w-xl space-y-3 rounded-lg border p-4">
    <h3 className="font-semibold">{tr("Insert a variable","הוספת משתנה","Εισαγωγή μεταβλητής")}</h3>
    {!catalog.available&&<p role="status" className="text-sm text-muted-foreground">{tr("Database fields unavailable or loading; you can add a custom variable.","שדות מסד הנתונים אינם זמינים או נטענים; אפשר להוסיף משתנה מותאם.","Τα πεδία βάσης δεδομένων δεν είναι διαθέσιμα ή φορτώνουν· μπορείτε να προσθέσετε μεταβλητή.")}</p>}
    <label className="grid gap-1 text-sm">{tr("Variable source","מקור המשתנה","Πηγή μεταβλητής")}<select className={field} value={choice} onChange={e=>{setChoice(e.target.value);setFallback("");}}>
      {choice.startsWith("field:")&&advancedVariables.includes(choice.slice(6) as VariableKey)&&<option hidden value={choice}>{variableLabel(choice.slice(6) as VariableKey,i18n.language)}</option>}<optgroup label={tr("Recipient","נמען","Παραλήπτης")}>{fields.filter(item=>!advancedVariables.includes(item.key as VariableKey)).map(item=><option key={item.key} value={"field:"+item.key}>{item.label}</option>)}{!fields.length&&<option disabled>{tr("No fields available","אין שדות זמינים","Δεν υπάρχουν διαθέσιμα πεδία")}</option>}</optgroup>
      <option value="new">{tr("Imported or custom variable","משתנה מיובא או מותאם","Εισαγόμενη ή προσαρμοσμένη μεταβλητή")}</option>
    </select></label>
    <details><summary className="min-h-11 cursor-pointer py-3">{tr("Advanced","מתקדם","Για προχωρημένους")}</summary><p className="text-sm">{tr("Last wrote to us is unavailable when the recipient time zone is unknown.","תאריך ההודעה האחרונה אינו זמין כאשר אזור הזמן של הנמען אינו ידוע.","Η ημερομηνία τελευταίου μηνύματος δεν είναι διαθέσιμη όταν η ζώνη ώρας του παραλήπτη είναι άγνωστη.")}</p><div className="flex flex-wrap gap-2">{fields.filter(item=>advancedVariables.includes(item.key as VariableKey)).map(item=><Button key={item.key} className="min-h-11 h-auto whitespace-normal" type="button" variant="outline" onClick={()=>{setChoice("field:"+item.key);setFallback("");}}>{item.label}</Button>)}</div></details>
    {choice.startsWith("field:")&&<p className="text-sm">{tr("Selected","נבחר","Επιλέχθηκε")}: {fields.find(item=>"field:"+item.key===choice)?.label ?? tr("Variable unavailable","משתנה לא זמין","Μη διαθέσιμη μεταβλητή")}</p>}
    {choice==="new"&&<p className="text-sm">{tr("The value comes from the recipient import; the default is used if it is missing.","הערך מגיע מייבוא הנמענים; אם הוא חסר, תופיע ברירת המחדל.","Η τιμή προέρχεται από την εισαγωγή παραληπτών· η προεπιλογή χρησιμοποιείται αν λείπει.")}</p>}
    {choice==="new"&&<label className="grid gap-1 text-sm">{tr("Variable name","שם המשתנה","Όνομα μεταβλητής")}<input dir="ltr" className={field} value={name} onChange={e=>setName(e.target.value)} placeholder="first_name"/></label>}
    {choice==="new"&&name.trim()&&!valid&&<p role="status" className="text-sm">{tr("Use an allowed custom name, not a reserved field.","השתמשו בשם מותאם מותר, לא בשדה שמור.","Χρησιμοποιήστε επιτρεπόμενο προσαρμοσμένο όνομα, όχι δεσμευμένο πεδίο.")}</p>}
    {allowDefaultEdit ? <><label className="grid gap-1 text-sm">{tr("Default value","ערך ברירת מחדל","Προεπιλεγμένη τιμή")}<input className={field} dir="auto" value={canDefault?fallback:""} disabled={!canDefault} onChange={e=>setFallback(e.target.value)}/></label>
    <p className="text-xs text-muted-foreground">{canDefault?tr("Used when the recipient has no value for this variable.","משמש כאשר לנמען אין ערך למשתנה זה.","Χρησιμοποιείται όταν ο παραλήπτης δεν έχει τιμή για τη μεταβλητή."):tr("Supplied by the server; no default is used.","הערך מגיע מהשרת; אין שימוש בברירת מחדל.","Παρέχεται από τον διακομιστή· δεν χρησιμοποιείται προεπιλογή.")}</p></> : <p className="text-xs text-muted-foreground">{tr(
      "Inserting a placeholder does not change saved default values.",
      "הוספת מציין מיקום לא משנה את ערכי ברירת המחדל השמורים.",
      "Η εισαγωγή συμβόλου δεν αλλάζει τις αποθηκευμένες προεπιλεγμένες τιμές.")}</p>}
    <Button className="min-h-11" type="button" disabled={!valid} onClick={insert}>{tr("Insert variable","הוספת משתנה","Εισαγωγή μεταβλητής")}</Button>
    {Object.entries(draft.variableDefaults).length>0&&<dl className="space-y-1 text-sm">{Object.entries(draft.variableDefaults).map(([k,v])=><div key={k} className="flex flex-wrap gap-2"><dt><bdi dir="auto">{variableLabel(k,i18n.language)||k}</bdi></dt><dd dir="auto">{v||tr("(empty)","(ריק)","(κενό)")}{!variableDefaultAllowed(k)&&<span className="ms-2 text-muted-foreground">{tr("(not used)","(לא בשימוש)","(δεν χρησιμοποιείται)")}</span>}</dd></div>)}</dl>}
  </section>;
}

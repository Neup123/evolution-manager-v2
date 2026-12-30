import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LinkPreviewOption } from "./LinkPreviewOption";

type Template = {text:string;linkPreview?:boolean;buttons?:{id:string;label:string}[]};
export type Trigger = {delayMinutes:number;existing:boolean;newRecipients:boolean;messageMode?:"same"|"different"|"none";templates?:Record<string,Template>};
type Props = {value:Trigger|null;onChange:(value:Trigger|null)=>void;templates:Record<string,Template>;fallback:string};

export function InboundTriggerEditor({value,onChange,templates,fallback}:Props) {
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.startsWith("he")?he:i18n.language.startsWith("el")?el:en;
  const [unit,setUnit]=useState(1);
  const [savedTemplates,setSavedTemplates]=useState<Record<string,Template>|undefined>(value?.templates);
  const mode=value?.messageMode??(value?.templates?"different":"same");
  const update=(patch:Partial<Trigger>)=>{if(value)onChange({...value,...patch});};
  const choose=(next:"same"|"different"|"none")=>{
    if(!value)return;
    if(value.templates)setSavedTemplates(value.templates);
    const {templates:_,...rest}=value;
    onChange(next==="different"?{...rest,messageMode:next,templates:savedTemplates??structuredClone(templates)}:{...rest,messageMode:next});
  };
  return <fieldset className="space-y-3 rounded border p-3"><legend>{tr("Inbound trigger","תגובה לפנייה נכנסת","Ενεργοποίηση από εισερχόμενο")}</legend>
    <label><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked?{delayMinutes:5,existing:true,newRecipients:false,messageMode:"same"}:null)}/> {tr("Enable inbound trigger","הפעלת תגובה לפנייה נכנסת","Ενεργοποίηση εισερχόμενης απόκρισης")}</label>
    {value&&<div className="grid gap-3">
      <label>{tr("Message","הודעה","Μήνυμα")} <select aria-label={tr("Message","הודעה","Μήνυμα")} value={mode} onChange={e=>choose(e.target.value as "same"|"different"|"none")}><option value="same">{tr("Same as list","כמו לרשימה","Όπως στη λίστα")}</option><option value="different">{tr("Different message","הודעה אחרת","Διαφορετικό μήνυμα")}</option><option value="none">{tr("No automatic message","ללא הודעה אוטומטית","Χωρίς αυτόματο μήνυμα")}</option></select></label>
      <label>{tr("Delay","זמן המתנה","Καθυστέρηση")} <input aria-label={tr("Delay","זמן המתנה","Καθυστέρηση")} type="number" min="0" step="any" value={value.delayMinutes/unit} onChange={e=>update({delayMinutes:Number(e.target.value)*unit})}/></label>
      <label>{tr("Unit","יחידת זמן","Μονάδα")} <select aria-label={tr("Unit","יחידת זמן","Μονάδα")} value={unit} onChange={e=>setUnit(Number(e.target.value))}><option value={1}>{tr("Minutes","דקות","Λεπτά")}</option><option value={60}>{tr("Hours","שעות","Ώρες")}</option><option value={1440}>{tr("Days","ימים","Ημέρες")}</option></select></label>
      {(!Number.isSafeInteger(value.delayMinutes)||value.delayMinutes<5||value.delayMinutes>525600)&&<p role="alert">{tr("Choose a whole number of minutes between 5 and 525600.","יש לבחור מספר שלם של דקות בין 5 ל־525600.","Επιλέξτε ακέραια λεπτά μεταξύ 5 και 525600.")}</p>}
      <label><input type="checkbox" checked={value.existing} onChange={e=>update({existing:e.target.checked})}/> {tr("Existing recipients","נמענים קיימים","Υπάρχοντες παραλήπτες")}</label>
      <label><input type="checkbox" checked={value.newRecipients} onChange={e=>update({newRecipients:e.target.checked})}/> {tr("New recipients","נמענים חדשים","Νέοι παραλήπτες")}</label>
      {mode==="different"&&Object.entries(value.templates??{}).map(([lang,t])=><div key={lang}><label className="grid gap-1">{tr("Inbound message","הודעה לפנייה נכנסת","Εισερχόμενο μήνυμα")} ({lang})<textarea dir="auto" value={t.text} onChange={e=>update({templates:{...value.templates,[lang]:{...t,text:e.target.value}}})}/></label><LinkPreviewOption languageCode={lang} value={t.linkPreview} hasButtons={(t.buttons?.length??0)>0} onChange={linkPreview=>update({templates:{...value.templates,[lang]:{...t,linkPreview}}})}/></div>)}
      {mode==="different"&&Object.entries(templates).filter(([lang])=>!value.templates?.[lang]).map(([lang,t])=><button type="button" className="w-fit rounded border px-3 py-2" key={lang} onClick={()=>update({templates:{...value.templates,[lang]:structuredClone(t)}})}>{tr("Add inbound language","הוספת שפה להודעה נכנסת","Προσθήκη γλώσσας εισερχόμενου")} {lang}</button>)}
      {mode==="different"&&!value.templates?.[fallback]&&<p role="alert">{tr("Add the fallback language to the campaign templates first.","יש להוסיף תחילה את שפת ברירת המחדל לתבניות הקמפיין.","Προσθέστε πρώτα την εναλλακτική γλώσσα στα πρότυπα.")}</p>}
    </div>}
  </fieldset>;
}

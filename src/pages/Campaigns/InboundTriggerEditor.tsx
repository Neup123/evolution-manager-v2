import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LinkPreviewOption } from "./LinkPreviewOption";
import { CampaignButtons } from "./CampaignButtons";
import { CampaignListFields } from "./CampaignListFields";
import { CampaignTemplateEditor, type EditableCampaignTemplate } from "./CampaignTemplateEditor";
import { applyCampaignMediaSelection, campaignTemplateType, type CampaignMediaPolicy } from "@/lib/campaign-media";

type Template = EditableCampaignTemplate;
const field = "min-h-11 w-full min-w-0 rounded border bg-background p-2";
const label = "grid min-w-0 gap-1";
const button = "min-h-11 max-w-full whitespace-normal rounded border px-3 py-2";
export type Trigger = {delayMinutes:number;existing:boolean;newRecipients:boolean;messageMode?:"same"|"different"|"none";templates?:Record<string,Template>};
type Props = {value:Trigger|null;onChange:(value:Trigger|null)=>void;templates:Record<string,Template>;fallback:string; defaults:Record<string,string>; onDefault:(key:string,value:string)=>void; optOutLine:(language:string)=>string; standardOptOutLine?:(language:string)=>string|undefined; optOutKeywords?:(language:string)=>readonly string[]; readOnly:boolean; mediaPolicy?:CampaignMediaPolicy; mediaPolicyLoading?:boolean; onMediaPending?:(language:string,pending:boolean)=>void; mediaReviewScope?:string; mediaReviewDisabled?:boolean};

export function InboundTriggerEditor({value,onChange,templates,fallback,defaults,onDefault,optOutLine,standardOptOutLine,optOutKeywords,readOnly,mediaPolicy,mediaPolicyLoading,onMediaPending,mediaReviewScope,mediaReviewDisabled}:Props) {
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.startsWith("he")?he:i18n.language.startsWith("el")?el:en;
  const [unit,setUnit]=useState(1);
  const [savedTemplates,setSavedTemplates]=useState<Record<string,Template>|undefined>(value?.templates);
  const [newLanguage,setNewLanguage]=useState("");
  const mode=value?.messageMode??(value?.templates?"different":"same");
  const update=(patch:Partial<Trigger>)=>{if(value)onChange({...value,...patch});};
  const choose=(next:"same"|"different"|"none")=>{
    if(!value)return;
    if(value.templates)setSavedTemplates(value.templates);
    const {templates:_,...rest}=value;
    onChange(next==="different"?{...rest,messageMode:next,templates:savedTemplates??structuredClone(templates)}:{...rest,messageMode:next});
  };
  return <fieldset className="min-w-0 space-y-3 rounded border p-3"><legend>{tr("Inbound trigger","תגובה לפנייה נכנסת","Ενεργοποίηση από εισερχόμενο")}</legend>
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked?{delayMinutes:5,existing:true,newRecipients:false,messageMode:"same"}:null)}/> {tr("Enable inbound trigger","הפעלת תגובה לפנייה נכנסת","Ενεργοποίηση εισερχόμενης απόκρισης")}</label>
    {value&&<div className="grid gap-3">
      <label className={label}>{tr("Message","הודעה","Μήνυμα")} <select className={field} aria-label={tr("Message","הודעה","Μήνυμα")} value={mode} onChange={e=>choose(e.target.value as "same"|"different"|"none")}><option value="same">{tr("Same as list","כמו לרשימה","Όπως στη λίστα")}</option><option value="different">{tr("Different message","הודעה אחרת","Διαφορετικό μήνυμα")}</option><option value="none">{tr("No automatic message","ללא הודעה אוטומטית","Χωρίς αυτόματο μήνυμα")}</option></select></label>
      <label className={label}>{tr("Delay","זמן המתנה","Καθυστέρηση")} <input className={field} aria-label={tr("Delay","זמן המתנה","Καθυστέρηση")} type="number" min="0" step="any" value={value.delayMinutes/unit} onChange={e=>update({delayMinutes:Number(e.target.value)*unit})}/></label>
      <label className={label}>{tr("Unit","יחידת זמן","Μονάδα")} <select className={field} aria-label={tr("Unit","יחידת זמן","Μονάδα")} value={unit} onChange={e=>setUnit(Number(e.target.value))}><option value={1}>{tr("Minutes","דקות","Λεπτά")}</option><option value={60}>{tr("Hours","שעות","Ώρες")}</option><option value={1440}>{tr("Days","ימים","Ημέρες")}</option></select></label>
      {(!Number.isSafeInteger(value.delayMinutes)||value.delayMinutes<5||value.delayMinutes>525600)&&<p role="alert">{tr("Choose a whole number of minutes between 5 and 525600.","יש לבחור מספר שלם של דקות בין 5 ל־525600.","Επιλέξτε ακέραια λεπτά μεταξύ 5 και 525600.")}</p>}
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={value.existing} onChange={e=>update({existing:e.target.checked})}/> {tr("Existing recipients","נמענים קיימים","Υπάρχοντες παραλήπτες")}</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={value.newRecipients} onChange={e=>update({newRecipients:e.target.checked})}/> {tr("New recipients","נמענים חדשים","Νέοι παραλήπτες")}</label>
      {mode==="different"&&Object.entries(value.templates??{}).map(([lang,t])=>{
        const updateTemplate=(patch:Partial<Template>)=>update({templates:{...value.templates,[lang]:{...t,...patch}}});
        return <div key={lang} className="min-w-0 space-y-3 rounded border p-3">
          <CampaignTemplateEditor language={lang} name={tr("Inbound message","הודעה לפנייה נכנסת","Εισερχόμενο μήνυμα")} template={t} optOutLine={optOutLine(lang)} standardOptOutLine={standardOptOutLine?.(lang)} optOutKeywords={optOutKeywords?.(lang)} defaults={defaults} readOnly={readOnly} mediaPolicy={mediaPolicy} mediaPolicyLoading={mediaPolicyLoading} mediaReviewScope={mediaReviewScope} mediaReviewDisabled={mediaReviewDisabled} onMediaSelection={selection=>update({templates:{...value.templates,[lang]:applyCampaignMediaSelection(t,selection)}})} onMediaPending={pending=>onMediaPending?.(lang,pending)} onText={text=>updateTemplate({text})} onDefault={onDefault}/>
          <LinkPreviewOption languageCode={lang} value={t.linkPreview} hasButtons={(t.buttons?.length??0)>0||!!t.list} messageType={campaignTemplateType(t)} onChange={linkPreview=>updateTemplate({linkPreview})}/>
          {campaignTemplateType(t)==="text"&&<>{!t.list&&<CampaignButtons language={lang} buttons={t.buttons??[]} onChange={buttons=>{
            const next={...t,buttons};if(buttons.length&&next.linkPreview===true)delete next.linkPreview;
            update({templates:{...value.templates,[lang]:next}});
          }}/>}<CampaignListFields language={lang} value={t.list} disabled={readOnly||(t.buttons?.length??0)>0} onChange={list=>{const next={...t};if(list){next.list=list;next.linkPreview=false;}else delete next.list;update({templates:{...value.templates,[lang]:next}});}}/></>}
          {!readOnly&&lang!==fallback&&<button type="button" className={button} onClick={()=>update({templates:Object.fromEntries(Object.entries(value.templates??{}).filter(([key])=>key!==lang))})}>
            {tr("Remove inbound language","הסרת שפה להודעה נכנסת","Αφαίρεση γλώσσας εισερχόμενου")} {lang}
          </button>}
        </div>;
      })}
      {mode==="different"&&!readOnly&&Object.entries(templates).filter(([lang])=>!value.templates?.[lang]).map(([lang,t])=><button type="button" className={button} key={lang} onClick={()=>update({templates:{...value.templates,[lang]:structuredClone(t)}})}>{tr("Add inbound language","הוספת שפה להודעה נכנסת","Προσθήκη γλώσσας εισερχόμενου")} {lang}</button>)}
      {mode==="different"&&!readOnly&&<div className="flex min-w-0 flex-wrap items-end gap-2">
        <label className={label}>{tr("Additional inbound language code","קוד שפה נוספת להודעה נכנסת","Κωδικός πρόσθετης γλώσσας εισερχόμενου")}
          <input className={field} dir="ltr" value={newLanguage} onChange={event=>setNewLanguage(event.target.value.trim().toLowerCase())}/>
        </label>
        <button type="button" className={button} disabled={!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(newLanguage)||Object.prototype.hasOwnProperty.call(value.templates??{},newLanguage)||Object.prototype.hasOwnProperty.call(templates,newLanguage)}
          onClick={()=>{update({templates:{...value.templates,[newLanguage]:{text:""}}});setNewLanguage("");}}>
          {tr("Add inbound-only language","הוספת שפה להודעה נכנסת בלבד","Προσθήκη γλώσσας μόνο για εισερχόμενα")}
        </button>
      </div>}
      {mode==="different"&&!value.templates?.[fallback]&&<p role="alert">{tr("Add the fallback language to the campaign templates first.","יש להוסיף תחילה את שפת ברירת המחדל לתבניות הקמפיין.","Προσθέστε πρώτα την εναλλακτική γλώσσα στα πρότυπα.")}</p>}
    </div>}
  </fieldset>;
}

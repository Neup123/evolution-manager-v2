import { CampaignLimits, emptyLimits, parseLimits } from "./CampaignLimits";
import { CampaignOptOutLineField, CampaignOptOutKeywordsField, displayedOptOutKeywords, displayedOptOutLine, formatOptOutKeywords, optOutDefault, parseOptOutKeywords } from "./CampaignOptOutFields";
import { OperatorProtection } from "./OperatorProtection";
import { CampaignOptOutThresholdField } from "./CampaignOptOutThresholdField";
import { parseOptOutPercent, storedOptOutPercent } from "@/lib/opt-out-threshold";
import { Pencil, Trash2 } from "lucide-react";
import { useVariableCatalog, variableText, type VariableKey } from "./variable-catalog";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";
import { LinkPreviewOption } from "./LinkPreviewOption";
import { applyCampaignMediaSelection, campaignTemplateType, hasCampaignMediaTemplate, validCampaignMessageTemplate, type CampaignMessageTemplate } from "@/lib/campaign-media";
import { confirmCampaignMediaReferences, useCampaignMediaPolicy } from "@/lib/queries/campaign-media";
import { CampaignButtons } from "./CampaignButtons";
import { CampaignListFields } from "./CampaignListFields";
import { CampaignSenders } from "./CampaignSenders";
import { InboundTriggerEditor, type Trigger } from "./InboundTriggerEditor";
import { CampaignDefinitionFields, validAdvancedCampaignFields } from "./CampaignDefinitionFields";
import { CampaignTemplateEditor } from "./CampaignTemplateEditor";
import { editableRunningCampaignContent, RunningCampaignContentEditor } from "./RunningCampaignContentEditor";

type Item={id:string;name?:string;state?:string};
type Editability = { editable: boolean; contentEditable?: boolean; reason: "sealed-after-start" | "has-send-records" | "lifecycle-unavailable" | null; lockedOutcomeStatusIds: string[] | null };
type WebhookMode = "keep" | "replace" | "remove";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([key,item]) => [key,canonical(item)]));
}
const same = (left: unknown, right: unknown) => JSON.stringify(canonical(left ?? null)) === JSON.stringify(canonical(right ?? null));
function rawOptOutKeywords(value:unknown):Record<string,string[]> {
  if(!value||typeof value!=="object"||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).flatMap(([lang,words])=>
    Array.isArray(words)&&words.every(word=>typeof word==="string")?[[lang,words]]:[]));
}
function optOutKeywordsForEditor(raw:Record<string,string[]>) {
  // A legacy API keyword can contain a line break and still be one phrase.
  // Show that phrase on one form line; never split it into broader matches.
  return formatOptOutKeywords(Object.fromEntries(Object.entries(raw).map(([lang,words])=>
    [lang,words.map(word=>word.replace(/[\r\n\u2028\u2029]+/g," "))])));
}
function optOutKeywordsAfterEdit(values:Record<string,string>,raw:Record<string,string[]>) {
  const prior=optOutKeywordsForEditor(raw);
  return Object.fromEntries(Object.entries(parseOptOutKeywords(values)).map(([lang,words])=>[
    lang,Object.prototype.hasOwnProperty.call(raw,lang)&&values[lang]===prior[lang]?raw[lang]:words,
  ]));
}
const validLanguage = (code:string) => /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(code);
function isWebhookDestination(value:string) {
  try { const url=new URL(value); return url.protocol==="https:"&&!url.username&&!url.password; } catch { return false; }
}
type Definition={id:string;name:string;editability?:Editability;contentRevision?:string|null;enrolledInstanceIds?:string[];startDate?:string;endDate?:string;sendingWindow?:{startHour:number;endHour:number};audience:unknown;participatingInstances:unknown;routingRules:unknown;optOutKeywords:unknown;optOutLines?:Record<string,string>;outcomeStatuses?:unknown;inboundTrigger?:unknown;webhook?:{targetUrl:string;configured:boolean};defaultDailyCap:number;hourlyCap?:number;warmup?:{startedAt:string;dailyCaps:number[]};optOutPausePercent?:number;followUpOfCampaignId?:string;cooldownDays:number;fallbackLanguage:string;templates:Record<string,CampaignMessageTemplate>;variableDefaults:Record<string,string>};
const field="min-h-11 min-w-0 rounded border bg-background p-2";
export function ManageCampaigns({campaigns,onChanged,onShowReplies}:{campaigns:Item[];onChanged:()=>void;onShowReplies:(id:string)=>void}){
  const {recipientVariables,advancedVariables,variableLabel,variableExample,variableDefaultAllowed,customNameAllowed}=useVariableCatalog();
  const queryClient=useQueryClient();
  const {i18n}=useTranslation(); const he=i18n.language.toLowerCase().startsWith("he");
  const tr=(en:string,heb:string,el?:string)=>he?heb:i18n.language.toLowerCase().startsWith("el")?(el??en):en;
  const stateLabel=(state?:string)=>({draft:tr("Draft","טיוטה","Πρόχειρο"),running:tr("Running","פעיל","Σε εξέλιξη"),paused:tr("Paused","מושהה","Σε παύση"),cancelled:tr("Cancelled","בוטל","Ακυρώθηκε"),completed:tr("Completed","הושלם","Ολοκληρώθηκε")} as Record<string,string> )[state??""]??tr("Unknown","לא ידוע","Άγνωστο");
  const [useDefaultWindow,setUseDefaultWindow]=useState(true);const [startDate,setStartDate]=useState("");const [endDate,setEndDate]=useState("");const [startHour,setStartHour]=useState(9);const [endHour,setEndHour]=useState(22);
  const [limits,setLimits]=useState(emptyLimits);
  const [optOutPercent,setOptOutPercent]=useState("");const [followUpOf,setFollowUpOf]=useState("");const [id,setId]=useState("");const [name,setName]=useState("");const [cap,setCap]=useState("");const [cooldown,setCooldown]=useState("");
  const [optOutLines,setOptOutLines]=useState<Record<string,string>>({});
  const [optOutKeywords,setOptOutKeywords]=useState<Record<string,string>>({});
  const optOutDefaults=useQuery({queryKey:["campaign-optout-defaults"],retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/opt-out-line-defaults");return data as Record<string,{text:string;keyword:string}>;}});
  const [templates,setTemplates]=useState<Definition["templates"]>({});const [defaults,setDefaults]=useState<Record<string,string>>({});
  const [fallback,setFallback]=useState("");const [newLanguage,setNewLanguage]=useState("");const [newOptOutLanguage,setNewOptOutLanguage]=useState("");const [extraOptOutLanguages,setExtraOptOutLanguages]=useState<string[]>([]);const [newVariable,setNewVariable]=useState("");const [selectedField,setSelectedField]=useState("");
  const [trigger,setTrigger]=useState<Trigger|null>(null);const [advanced,setAdvanced]=useState<Record<string,string>>({});const [webhookMode,setWebhookMode]=useState<WebhookMode>("keep");const [webhookUrl,setWebhookUrl]=useState("");const [webhookSecret,setWebhookSecret]=useState("");
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [confirm,setConfirm]=useState(false);
  const selected=campaigns.find(c=>c.id===id);
  const mediaPolicyQuery=useCampaignMediaPolicy(!!id);
  const mediaPolicy=mediaPolicyQuery.policy;
  const [mediaPending,setMediaPending]=useState<Record<string,boolean>>({});
  const anyMediaPending=Object.values(mediaPending).some(Boolean);
  function updateMediaPending(key:string,pending:boolean){setMediaPending(old=>old[key]===pending?old:{...old,[key]:pending});}
  const original=useRef<Definition|undefined>(undefined);
  const [sendUncertain,setSendUncertain]=useState(false);
  const query=useQuery({queryKey:["campaign-manage",id],enabled:!!id,retry:false,queryFn:async()=>{
    const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id));
    if(data?.id!==id||typeof data.name!=="string"||!data.templates||!data.variableDefaults)throw Error("Invalid campaign");return data as Definition;
  }});
  function edit(){if(!query.data)return;setMediaPending({});original.current=query.data;setName(query.data.name);setUseDefaultWindow(!query.data.sendingWindow);setStartDate(query.data.startDate??"");setEndDate(query.data.endDate??"");setStartHour(query.data.sendingWindow?.startHour??9);setEndHour(query.data.sendingWindow?.endHour??22);setCap(String(query.data.defaultDailyCap));setLimits({hourly:query.data.hourlyCap?.toString()??"",startedAt:query.data.warmup?.startedAt??"",dailyCaps:query.data.warmup?.dailyCaps.join(", ")??""});setOptOutPercent(storedOptOutPercent(query.data));setFollowUpOf(query.data.followUpOfCampaignId??"");setCooldown(String(query.data.cooldownDays));setTemplates(structuredClone(query.data.templates));setOptOutLines({...query.data.optOutLines});setOptOutKeywords(optOutKeywordsForEditor(rawOptOutKeywords(query.data.optOutKeywords)));setDefaults({...query.data.variableDefaults});setFallback(query.data.fallbackLanguage);setNewLanguage("");setNewOptOutLanguage("");setExtraOptOutLanguages([]);setNewVariable("");setSelectedField("");setWebhookMode("keep");setWebhookUrl(query.data.webhook?.targetUrl??"");setWebhookSecret("");
    const d=query.data;setTrigger((d.inboundTrigger as Trigger|null)??null);setAdvanced(Object.fromEntries(["audience","participatingInstances","routingRules","outcomeStatuses"].map(key=>[key,JSON.stringify((d as unknown as Record<string,unknown>)[key]??null,null,2)])));setError("");setNotice("");setSendUncertain(false);}
  const editability=query.data?.editability;
  const editable=selected?.state==="draft"&&editability?.editable===true;
  const [content,setContent]=useState<ReturnType<typeof editableRunningCampaignContent>>(null);
  const editableContent=!query.isError&&(selected?.state==="running"||selected?.state==="paused")
    ? editableRunningCampaignContent(query.data) : null;
  const lockedOutcomeStatusIds=Array.isArray(editability?.lockedOutcomeStatusIds)?editability.lockedOutcomeStatusIds:null;
  const lockExplanation=editableContent?
    tr("Campaign safety and scheduling stay locked. Edit only message text and opt-out wording for future sends.",
      "הגדרות הבטיחות והתזמון נשארות נעולות. ניתן לערוך רק את נוסח ההודעות ואת נוסח ההסרה לשליחות עתידיות.",
      "Οι ρυθμίσεις ασφαλείας και χρονισμού παραμένουν κλειδωμένες. Αλλάζουν μόνο τα κείμενα μηνυμάτων και εξαίρεσης για μελλοντικές αποστολές."):
    editability?.reason==="has-send-records"?
    tr("Read-only: this campaign already has send records. Changes could rewrite how past recipients and messages are reported.",
      "לצפייה בלבד: לקמפיין כבר יש רשומות שליחה. שינויים עלולים לשנות את הדיווח על נמענים והודעות קודמות.",
      "Μόνο για ανάγνωση: η καμπάνια έχει ήδη εγγραφές αποστολής. Η αλλαγή θα μπορούσε να επηρεάσει τις αναφορές για παλαιότερους παραλήπτες και μηνύματα."):
    editability?.reason==="sealed-after-start"||(!!selected?.state&&selected.state!=="draft")?
    tr("Read-only: only drafts can be edited. After launch or closure, these settings are kept so queued messages, safety limits and reply history stay consistent.",
      "לצפייה בלבד: ניתן לערוך רק טיוטות. לאחר הפעלה או סגירה ההגדרות נשמרות כדי להגן על הודעות בתור, מגבלות הבטיחות והיסטוריית התשובות.",
      "Μόνο για ανάγνωση: μπορείτε να επεξεργαστείτε μόνο πρόχειρα. Μετά την έναρξη ή το κλείσιμο, οι ρυθμίσεις διατηρούνται για τα μηνύματα στην ουρά, τα όρια ασφαλείας και το ιστορικό απαντήσεων."):
    tr("Read-only: the server could not confirm this campaign is safe to edit. Reload before trying again.",
      "לצפייה בלבד: השרת לא הצליח לאשר שאפשר לערוך את הקמפיין בבטחה. יש לטעון מחדש לפני ניסיון נוסף.",
      "Μόνο για ανάγνωση: ο διακομιστής δεν μπόρεσε να επιβεβαιώσει ότι η επεξεργασία είναι ασφαλής. Φορτώστε ξανά πριν δοκιμάσετε.");
  const [editing,setEditing]=useState(false);
  const [openedForEdit,setOpenedForEdit]=useState(false);
  const needReadback=sendUncertain||(editing&&openedForEdit&&!editable);
  function begin(){if(!query.data||query.isFetching)return;edit();setOpenedForEdit(editable);setEditing(true);}
  function choose(value:string){setMediaPending({});setId(value);original.current=undefined;setEditing(false);setContent(null);setConfirm(false);setError("");setNotice("");}
  const validTrigger=!trigger||(Number.isSafeInteger(trigger.delayMinutes)&&trigger.delayMinutes>=5&&trigger.delayMinutes<=525600&&(trigger.existing||trigger.newRecipients)&&(trigger.messageMode!=="different"||(!!trigger.templates?.[fallback]&&Object.values(trigger.templates).every(t=>validCampaignMessageTemplate(t,mediaPolicy)))));
  const parsedOptOutPercent=parseOptOutPercent(optOutPercent);
  const validPercent=parsedOptOutPercent.valid;
  const valid=!!parseLimits(limits)&&validPercent&&validTrigger&&validAdvancedCampaignFields(advanced)&&Object.values(optOutLines).every(line=>!!line.trim())&&(!startDate||!endDate||startDate<=endDate)&&(useDefaultWindow||startHour<endHour)&&name.trim()!==""&&cap!==""&&cooldown!==""&&Number.isSafeInteger(Number(cap))&&Number(cap)>=0&&Number.isSafeInteger(Number(cooldown))&&Number(cooldown)>=0&&Object.values(templates).every(t=>validCampaignMessageTemplate(t,mediaPolicy))&&!anyMediaPending&&Object.prototype.hasOwnProperty.call(templates,fallback)&&Object.keys(templates).length>0;
  async function save(){
    const before=original.current;
    if(!editable||!valid||busy||sendUncertain||before?.id!==id)return;
    const parsed=Object.fromEntries(Object.entries(advanced).map(([key,value])=>[key,JSON.parse(value)]));
    if(webhookMode==="replace"&&(!isWebhookDestination(webhookUrl.trim())||!webhookSecret.trim())){
      setError(tr("Enter an HTTPS webhook URL without login details and a new signing secret.",
        "יש להזין כתובת HTTPS ל־Webhook ללא פרטי התחברות ומפתח חתימה חדש.",
        "Εισαγάγετε URL HTTPS χωρίς στοιχεία σύνδεσης και νέο μυστικό υπογραφής."));return;
    }
    const rawKeywords=rawOptOutKeywords(before.optOutKeywords);
    const candidate:Record<string,unknown>={name:name===before.name?before.name:name.trim(),startDate:startDate||null,endDate:endDate||null,
      sendingWindow:useDefaultWindow?null:{startHour,endHour},defaultDailyCap:Number(cap),hourlyCap:parseLimits(limits)?.hourlyCap??null,
      warmup:parseLimits(limits)?.warmup??null,optOutPausePercent:parsedOptOutPercent.value??null,
      followUpOfCampaignId:followUpOf||null,cooldownDays:Number(cooldown),templates,optOutLines,
      optOutKeywords:optOutKeywordsAfterEdit(optOutKeywords,rawKeywords),variableDefaults:defaults,fallbackLanguage:fallback,inboundTrigger:trigger,...parsed};
    const old:Record<string,unknown>={...before,optOutLines:before.optOutLines??{},optOutKeywords:rawKeywords};
    // Clearing an explicit legacy null/malformed value is a real deletion,
    // even though the generic comparison treats absent and null as equal.
    const patch=Object.fromEntries(Object.entries(candidate).filter(([key,value])=>
      key==="optOutPausePercent"&&value===null?Object.prototype.hasOwnProperty.call(before,key):!same(value,old[key])));
    if(webhookMode==="remove"&&before.webhook)patch.webhook=null;
    if(webhookMode==="replace")patch.webhook={targetUrl:webhookUrl.trim(),signingSecret:webhookSecret};
    if(!Object.keys(patch).length){
      setError("");setNotice(tr("No changes to save.","אין שינויים לשמור.","Δεν υπάρχουν αλλαγές για αποθήκευση."));return;
    }
    setBusy(true);setError("");setNotice("");let writeStarted=false;
    try{
      if(!await confirmCampaignMediaReferences([...Object.values(templates),...Object.values(trigger?.templates??{})],mediaPolicy))throw new Error("Campaign media readback failed");
      writeStarted=true;await apiGlobal.patch("/campaigns/"+encodeURIComponent(id),patch);
      const refreshed=(await query.refetch({throwOnError:true})).data;
      if(!refreshed||Object.entries(patch).some(([key,value])=>{
        if(key==="webhook")return value===null?!!refreshed.webhook:
          !refreshed.webhook?.configured||refreshed.webhook.targetUrl!==webhookUrl.trim();
        if(key==="optOutPausePercent"&&value===null)return Object.prototype.hasOwnProperty.call(refreshed,key);
        return !same(value,(refreshed as unknown as Record<string,unknown>)[key]);
      }))throw Error("Draft readback did not match");
      if(Object.prototype.hasOwnProperty.call(patch,"optOutPausePercent"))await queryClient.invalidateQueries({queryKey:["campaign-sender-protection"]});
      onChanged();setWebhookSecret("");setEditing(false);setNotice(tr("Draft saved.","הטיוטה נשמרה.","Το πρόχειρο αποθηκεύτηκε."));
    }catch(error){
      if(!writeStarted){setError(tr("Media references could not be verified. No campaign changes were submitted; verify the files before saving.","לא ניתן לאמת את ההפניות למדיה. לא נשלחו שינויים לקמפיין; אמתו את הקבצים לפני השמירה.","Οι αναφορές πολυμέσων δεν επαληθεύτηκαν. Δεν υποβλήθηκαν αλλαγές καμπάνιας· επαληθεύστε τα αρχεία πριν αποθηκεύσετε."));return;}
      const status=(error as {response?:{status?:number}})?.response?.status;
      if(status===409){
        // Re-read the authoritative lifecycle/lock state before another edit.
        // Old local values cannot be submitted after a conflicting write.
        setSendUncertain(true);setWebhookSecret("");
        query.refetch();
        setError(tr("The campaign changed or a setting is now protected. Reload the saved settings before trying again.",
          "הקמפיין השתנה או שהגדרה ננעלה. יש לטעון את ההגדרות השמורות לפני ניסיון נוסף.",
          "Η καμπάνια άλλαξε ή μια ρύθμιση προστατεύεται πλέον. Φορτώστε ξανά τις αποθηκευμένες ρυθμίσεις πριν δοκιμάσετε."));
      }else if(status===400){
        setError(tr("Changes were not saved. Check that each opt-out line contains a configured response word and review the other fields.",
          "השינויים לא נשמרו. בדקו שבכל שורת הסרה יש מילת תגובה מוגדרת ובדקו את יתר השדות.",
          "Οι αλλαγές δεν αποθηκεύτηκαν. Ελέγξτε ότι κάθε γραμμή εξαίρεσης περιέχει μια καθορισμένη λέξη απάντησης και ελέγξτε τα υπόλοιπα πεδία."));
      }else{
        setSendUncertain(true);setWebhookSecret("");
        setError(tr("Could not confirm the save. Reload the campaign before retrying.",
          "לא ניתן לאשר את השמירה. יש לטעון מחדש לפני ניסיון נוסף.",
          "Δεν επιβεβαιώθηκε η αποθήκευση. Φορτώστε ξανά την καμπάνια πριν δοκιμάσετε ξανά."));
      }
    }finally{setBusy(false);}
  }
  async function reloadSettings(){
    setBusy(true);
    try{await query.refetch({throwOnError:true});setEditing(false);setSendUncertain(false);setError("");}
    catch{setError(tr("Could not reload the saved settings.","לא ניתן לטעון שוב את ההגדרות השמורות.","Δεν ήταν δυνατή η επαναφόρτωση των αποθηκευμένων ρυθμίσεων."));}
    finally{setBusy(false);}
  }
  async function remove(){if(!editable||!confirm||busy)return;setBusy(true);setError("");try{await apiGlobal.delete("/campaigns/"+encodeURIComponent(id));setEditing(false);setConfirm(false);setId("");onChanged();setNotice(tr("Draft deleted. Related records are retained.","הטיוטה נמחקה. הרשומות הקשורות נשמרו.","Το πρόχειρο διαγράφηκε. Οι σχετικές εγγραφές διατηρούνται."));}catch{setError(tr("Could not delete the draft. Reload before retrying.","לא ניתן למחוק את הטיוטה. יש לרענן לפני ניסיון נוסף.","Δεν ήταν δυνατή η διαγραφή. Φορτώστε ξανά πριν δοκιμάσετε."));}finally{setBusy(false);}}
  return <section aria-label={tr("Manage campaigns","ניהול קמפיינים","Διαχείριση καμπανιών")} className="space-y-4">
    <OperatorProtection key={id||"all"} campaignId={id||undefined} campaignName={selected?.name} campaignStateLabel={selected?stateLabel(selected.state):undefined}/><h2 className="font-semibold">{tr("Manage campaigns","ניהול קמפיינים","Διαχείριση καμπανιών")}</h2><label className="grid gap-1">{tr("Campaign","קמפיין","Καμπάνια")}<select aria-label={tr("Campaign","קמפיין","Καμπάνια")} className={field} value={id} disabled={busy} onChange={e=>choose(e.target.value)}><option value="">{tr("Select a campaign","בחירת קמפיין","Επιλέξτε καμπάνια")}</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name||c.id} · {stateLabel(c.state)}</option>)}</select></label>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}{query.isFetching&&<p role="status">{tr("Loading campaign…","טוען קמפיין…","Φόρτωση καμπάνιας…")}</p>}{query.isError&&<><p role="alert">{tr("Campaign unavailable.","הקמפיין אינו זמין.","Η καμπάνια δεν είναι διαθέσιμη.")}</p><Button onClick={()=>query.refetch()}>{tr("Retry","נסה שוב","Δοκιμή ξανά")}</Button></>}
    {query.data&&selected&&<>{(selected.state==="running"||selected.state==="paused")&&<CampaignSenders campaignId={id}/>}<p>{tr("State:","מצב:","Κατάσταση:")} {stateLabel(selected.state)}</p>{(hasCampaignMediaTemplate(query.data.templates)||hasCampaignMediaTemplate((query.data.inboundTrigger as Trigger|null)?.templates??{}))&&mediaPolicy?.dispatchAvailable!==true&&<p role="status" className="text-sm">{tr("Media campaign sending is not enabled or verified. Do not start or resume media sending; no delivery is implied.","שליחת קמפיין מדיה אינה מופעלת או מאומתת. אין להתחיל או לחדש שליחת מדיה; אין להסיק שבוצעה שליחה.","Η αποστολή καμπάνιας πολυμέσων δεν είναι ενεργή ή επαληθευμένη. Μην ξεκινήσετε ή συνεχίσετε αποστολή· δεν υποδηλώνεται παράδοση.")}</p>}{!editable?<><p>{lockExplanation}</p><Button type="button" className="min-h-11 max-w-full whitespace-normal" variant="outline" disabled={busy||editing||!!content||query.isFetching} onClick={begin}>{tr("View campaign settings","הצגת הגדרות הקמפיין","Προβολή ρυθμίσεων καμπάνιας")}</Button>
      {editableContent&&<Button type="button" className="min-h-11 max-w-full whitespace-normal" disabled={busy||editing||!!content||query.isFetching}
        onClick={()=>{setNotice("");setError("");setContent(editableContent);}}>{tr("Edit text for future sends","עריכת נוסח לשליחות עתידיות","Επεξεργασία κειμένου για μελλοντικές αποστολές")}</Button>}</>:<><Button className="min-h-11 min-w-11" aria-label={tr("Edit draft","עריכת טיוטה","Επεξεργασία πρόχειρου")} title={tr("Edit draft","עריכת טיוטה","Επεξεργασία πρόχειρου")} disabled={busy||editing||query.isFetching} onClick={begin}><Pencil aria-hidden="true" size={18}/></Button><Button className="min-h-11 min-w-11" aria-label={tr("Delete draft","מחיקת טיוטה","Διαγραφή πρόχειρου")} title={tr("Delete draft","מחיקת טיוטה","Διαγραφή πρόχειρου")} disabled={busy} variant="outline" onClick={()=>setConfirm(true)}><Trash2 aria-hidden="true" size={18}/></Button>{confirm&&<div role="group" aria-label={tr("Confirm deletion","אישור מחיקה","Επιβεβαίωση διαγραφής")}><p>{tr("Delete this draft? Related records are retained.","למחוק את הטיוטה? הרשומות הקשורות יישמרו.","Να διαγραφεί το πρόχειρο; Οι σχετικές εγγραφές διατηρούνται.")}</p><Button className="min-h-11 max-w-full whitespace-normal" disabled={busy} onClick={remove}>{tr("Confirm delete","אישור מחיקה","Επιβεβαίωση διαγραφής")}</Button><Button className="min-h-11 max-w-full whitespace-normal" disabled={busy} variant="outline" onClick={()=>setConfirm(false)}>{tr("Cancel","ביטול","Ακύρωση")}</Button></div>}</>}
    {selected&&<Button type="button" variant="outline" disabled={busy} onClick={()=>onShowReplies(selected.id)}>{tr("View campaign replies","הצגת תשובות הקמפיין","Προβολή απαντήσεων καμπάνιας")}</Button>}
    {content&&<RunningCampaignContentEditor key={content.id} initial={content} available={!!editableContent}
      currentRevision={query.data?.contentRevision} optOutDefaults={optOutDefaults.data} mediaPolicy={mediaPolicy}
      readback={async()=>(await query.refetch({throwOnError:true})).data} setParentBusy={setBusy}
      onChanged={onChanged} onClose={()=>setContent(null)}/>}
    {editing&&<>{!needReadback&&<fieldset disabled={busy||!editable} className="min-w-0 space-y-3" aria-label={tr("Campaign settings","הגדרות קמפיין","Ρυθμίσεις καμπάνιας")}><fieldset className="grid gap-3 rounded border p-3 sm:grid-cols-2"><legend>{tr("Sending schedule","לוח זמנים לשליחה","Πρόγραμμα αποστολής")}</legend><p className="text-sm sm:col-span-2">{tr("Dates and hours use each recipient’s time zone. The end date is inclusive; Shabbat restrictions apply.","התאריכים והשעות לפי אזור הזמן של הנמען. תאריך הסיום כולל את אותו יום; מגבלות שבת חלות.","Οι ημερομηνίες και ώρες ακολουθούν τη ζώνη κάθε παραλήπτη. Η λήξη περιλαμβάνεται· ισχύουν οι περιορισμοί Σαββάτου.")}</p><label className="grid min-w-0 gap-1">{tr("Start date","תאריך התחלה","Ημερομηνία έναρξης")}<input type="date" className={field} value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label className="grid min-w-0 gap-1">{tr("End date","תאריך סיום","Ημερομηνία λήξης")}<input type="date" className={field} value={endDate} onChange={e=>setEndDate(e.target.value)}/></label><label className="flex min-h-11 flex-wrap items-center gap-2 sm:col-span-2"><input type="checkbox" checked={useDefaultWindow} onChange={e=>setUseDefaultWindow(e.target.checked)}/> {tr("Use default window","שימוש בשעות ברירת המחדל","Χρήση προεπιλεγμένου ωραρίου")} <bdi dir="ltr" className="whitespace-nowrap">(09:00–22:00)</bdi></label><label className="grid min-w-0 gap-1">{tr("Start hour","שעת התחלה","Ώρα έναρξης")}<select disabled={useDefaultWindow} className={field} value={startHour} onChange={e=>setStartHour(Number(e.target.value))}>{Array.from({length:24},(_,n)=><option key={n} value={n}>{String(n).padStart(2,"0")}:00</option>)}</select></label><label className="grid min-w-0 gap-1">{tr("End hour","שעת סיום","Ώρα λήξης")}<select disabled={useDefaultWindow} className={field} value={endHour} onChange={e=>setEndHour(Number(e.target.value))}>{Array.from({length:24},(_,i)=><option key={i+1} value={i+1}>{String(i+1).padStart(2,"0")}:00</option>)}</select></label>{((startDate&&endDate&&startDate>endDate)||(!useDefaultWindow&&startHour>=endHour))&&<p role="alert">{tr("Check the start and end of the schedule.","יש לבדוק את תחילת וסיום לוח הזמנים.","Ελέγξτε την έναρξη και λήξη του προγράμματος.")}</p>}</fieldset><label className="grid gap-1">{tr("Campaign name","שם הקמפיין","Όνομα καμπάνιας")}<input className={field} value={name} onChange={e=>setName(e.target.value)}/></label><label className="grid gap-1">{tr("Daily cap per number","מכסה יומית למספר","Ημερήσιο όριο ανά αριθμό")}<input className={field} type="number" min="0" value={cap} onChange={e=>setCap(e.target.value)}/></label><CampaignLimits value={limits} onChange={setLimits}/><CampaignOptOutThresholdField value={optOutPercent} onChange={setOptOutPercent}/><label className="grid gap-1">{tr("Follow-up to campaign (optional)","המשך לקמפיין (רשות)","Συνέχεια καμπάνιας (προαιρετικό)")}<select className={field} value={followUpOf} onChange={e=>setFollowUpOf(e.target.value)}><option value="">{tr("Not a follow-up","לא הודעת המשך","Όχι συνέχεια")}</option>{followUpOf&&!campaigns.some(c=>c.id===followUpOf)&&<option value={followUpOf}>{followUpOf}</option>}{campaigns.filter(c=>c.id!==id).map(c=><option key={c.id} value={c.id}>{c.name??c.id}</option>)}</select></label><label className="grid gap-1">{tr("Cooldown days","ימי המתנה בין קמפיינים","Ημέρες αναμονής μεταξύ καμπανιών")}<input className={field} type="number" min="0" value={cooldown} onChange={e=>setCooldown(e.target.value)}/></label><label className="grid gap-1">{tr("Fallback language","שפת ברירת מחדל","Εναλλακτική γλώσσα")}<select className={field} value={fallback} onChange={e=>setFallback(e.target.value)}>{Object.keys(templates).map(lang=><option key={lang} value={lang}>{lang}</option>)}</select></label>
    <CampaignDefinitionFields key={id} id={id} values={advanced} onChange={(key,value)=>setAdvanced(old=>({...old,[key]:value}))} readOnly={!editable} lockedOutcomeStatusIds={lockedOutcomeStatusIds} enrolledInstanceIds={query.data.enrolledInstanceIds}/>
    {Object.entries(templates).map(([lang,t])=><div key={lang} className="space-y-2 rounded border p-3"><CampaignTemplateEditor language={lang} name={tr("Template","תבנית","Πρότυπο")} template={t} optOutLine={displayedOptOutLine(optOutLines,optOutDefaults.data,lang,fallback)} standardOptOutLine={optOutDefault(optOutDefaults.data,lang,fallback)?.text} optOutKeywords={displayedOptOutKeywords(optOutLines,optOutDefaults.data,parseOptOutKeywords(optOutKeywords),lang,fallback)} defaults={defaults} readOnly={!editable} mediaPolicy={mediaPolicy} mediaPolicyLoading={mediaPolicyQuery.loading} mediaReviewScope={JSON.stringify([id,query.data.contentRevision])} mediaReviewDisabled={!editable||busy} onMediaSelection={selection=>setTemplates(old=>({...old,[lang]:applyCampaignMediaSelection(old[lang],selection)}))} onMediaPending={pending=>updateMediaPending("primary:"+lang,pending)} onText={text=>setTemplates(old=>({...old,[lang]:{...old[lang],text}}))} onDefault={(key,value)=>setDefaults(old=>({...old,[key]:value}))}/><CampaignOptOutLineField language={lang} value={displayedOptOutLine(optOutLines,optOutDefaults.data,lang,fallback)} defaultUnavailable={optOutDefaults.isError&&!Object.prototype.hasOwnProperty.call(optOutLines,lang)} onChange={value=>setOptOutLines(old=>({...old,[lang]:value}))}/>
      {editable&&Object.prototype.hasOwnProperty.call(optOutLines,lang)&&<Button className="min-h-11 max-w-full whitespace-normal" type="button" variant="outline" onClick={()=>setOptOutLines(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==lang)))}>
        {tr("Use default opt-out line","שימוש בשורת ההסרה המוגדרת כברירת מחדל","Χρήση προεπιλεγμένης γραμμής εξαίρεσης")} ({lang})
      </Button>}
      <CampaignOptOutKeywordsField language={lang} value={optOutKeywords[lang]??""} defaultKeyword={optOutDefault(optOutDefaults.data,lang,fallback)?.keyword} onChange={value=>setOptOutKeywords(old=>({...old,[lang]:value}))}/>
      {editable&&Object.prototype.hasOwnProperty.call(optOutKeywords,lang)&&<Button className="min-h-11 max-w-full whitespace-normal" type="button" variant="outline" onClick={()=>setOptOutKeywords(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==lang)))}>
        {tr("Reset additional opt-out keywords","איפוס מילות הסרה נוספות","Επαναφορά πρόσθετων λέξεων-κλειδιών εξαίρεσης")} ({lang})
      </Button>}
      <LinkPreviewOption languageCode={lang} value={t.linkPreview} hasButtons={(t.buttons?.length??0)>0||!!t.list} messageType={campaignTemplateType(t)} onChange={linkPreview=>setTemplates(old=>({...old,[lang]:{...old[lang],linkPreview}}))}/>{campaignTemplateType(t)==="text"&&<>{!t.list&&<CampaignButtons language={lang} buttons={t.buttons??[]} onChange={buttons=>setTemplates(old=>{const next={...old[lang],buttons};if(buttons.length&&next.linkPreview===true)delete next.linkPreview;return {...old,[lang]:next};})}/>}<CampaignListFields language={lang} value={t.list} disabled={!editable||(t.buttons?.length??0)>0} onChange={list=>setTemplates(old=>{const next={...old[lang]};if(list){next.list=list;next.linkPreview=false;}else delete next.list;return {...old,[lang]:next};})}/></> }{editable&&<Button type="button" variant="outline" disabled={lang===fallback} onClick={()=>setTemplates(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==lang)))}>{tr("Remove language","הסרת שפה","Αφαίρεση γλώσσας")} {lang}</Button>}</div>)}
    {editable&&<><label className="grid gap-1">{tr("New language code","קוד שפה חדש","Νέος κωδικός γλώσσας")}<input className={field} dir="ltr" value={newLanguage} onChange={e=>setNewLanguage(e.target.value.toLowerCase())}/></label><Button type="button" disabled={!validLanguage(newLanguage)||Object.prototype.hasOwnProperty.call(templates,newLanguage)} onClick={()=>{setTemplates(old=>({...old,[newLanguage]:{text:""}}));setNewLanguage("");}}>{tr("Add language","הוספת שפה","Προσθήκη γλώσσας")}</Button></>}
    {Object.entries(defaults).map(([key,value])=><div key={key} className="flex min-w-0 flex-wrap items-end gap-2"><label className="grid min-w-[min(100%,12rem)] flex-1 gap-1">{variableText(i18n.language,"Default:","ברירת מחדל:","Προεπιλογή:")} {variableLabel(key,i18n.language)||key}<input className={field} value={value} disabled={!variableDefaultAllowed(key)} onChange={e=>setDefaults(old=>({...old,[key]:e.target.value}))}/>{!variableDefaultAllowed(key)&&<span className="text-sm text-muted-foreground">{tr("This existing default is not used by the server.","ברירת המחדל הקיימת אינה בשימוש בשרת.","Η υπάρχουσα προεπιλογή δεν χρησιμοποιείται από τον διακομιστή.")}</span>}</label>{editable&&<Button className="min-h-11 max-w-full whitespace-normal" type="button" variant="outline" onClick={()=>setDefaults(old=>Object.fromEntries(Object.entries(old).filter(([name])=>name!==key)))}>{variableText(i18n.language,"Remove variable","הסרת משתנה","Αφαίρεση μεταβλητής")} {variableLabel(key,i18n.language)||key}</Button>}</div>)}
    {editable&&<><label className="grid gap-1">{variableText(i18n.language,"Recipient variable","משתנה נמען","Μεταβλητή παραλήπτη")}<select className={field} value={selectedField} onChange={e=>setSelectedField(e.target.value)}><option value="">{variableText(i18n.language,"Select field","בחירת שדה","Επιλέξτε πεδίο")}</option>{recipientVariables.map(key=><option key={key} value={key}>{variableLabel(key,i18n.language)} · {variableExample(key,i18n.language)}</option>)}</select></label><Button type="button" disabled={!selectedField||!variableDefaultAllowed(selectedField)||Object.prototype.hasOwnProperty.call(defaults,selectedField)} onClick={()=>setDefaults(old=>({...old,[selectedField]:""}))}>{variableText(i18n.language,"Add recipient variable","הוספת משתנה נמען","Προσθήκη μεταβλητής παραλήπτη")}</Button>{selectedField&&!variableDefaultAllowed(selectedField)&&<p className="text-sm">{tr("Use this placeholder in the template. The server supplies the value; no default is used.","השתמשו במשתנה הזה בתבנית. הערך מגיע מהשרת, ללא ברירת מחדל.","Χρησιμοποιήστε αυτό το σύμβολο στο πρότυπο. Η τιμή παρέχεται από τον διακομιστή, χωρίς προεπιλογή.")} <code dir="ltr">{"{{"+selectedField+"}}"}</code></p>}
    <details><summary className="min-h-11 cursor-pointer py-3">{variableText(i18n.language,"Advanced","מתקדם","Για προχωρημένους")}</summary><div className="flex flex-wrap gap-2">{advancedVariables.map((key:VariableKey)=>variableDefaultAllowed(key)?<Button key={key} className="min-h-11 h-auto whitespace-normal" type="button" variant="outline" disabled={Object.prototype.hasOwnProperty.call(defaults,key)} onClick={()=>setDefaults(old=>({...old,[key]:""}))}>{variableLabel(key,i18n.language)} · {variableExample(key,i18n.language)}</Button>:<div key={key} className="rounded border p-2 text-sm"><p>{variableLabel(key,i18n.language)} · {variableExample(key,i18n.language)}</p><p>{tr("Server value; no default.","ערך מהשרת; ללא ברירת מחדל.","Τιμή διακομιστή· χωρίς προεπιλογή.")} <code dir="ltr">{"{{"+key+"}}"}</code></p></div>)}</div></details><p className="text-sm">{variableText(i18n.language,"Custom values come from the recipient import; defaults are used when missing.","ערכים מותאמים מגיעים מייבוא הנמענים; כשחסר ערך משתמשים בברירת המחדל.","Οι προσαρμοσμένες τιμές προέρχονται από την εισαγωγή παραληπτών· η προεπιλογή χρησιμοποιείται όταν λείπουν.")}</p><label className="grid gap-1">{variableText(i18n.language,"New variable name","שם משתנה חדש","Όνομα νέας μεταβλητής")}<input className={field} value={newVariable} onChange={e=>setNewVariable(e.target.value)}/></label><Button type="button" disabled={!customNameAllowed(newVariable)||Object.prototype.hasOwnProperty.call(defaults,newVariable)} onClick={()=>{setDefaults(old=>({...old,[newVariable]:""}));setNewVariable("");}}>{variableText(i18n.language,"Add custom variable","הוספת משתנה מותאם","Προσθήκη προσαρμοσμένης μεταβλητής")}</Button><p className="text-sm">{variableText(i18n.language,"Use ","השתמשו ב־","Χρησιμοποιήστε ")}{'{{variable}}'}{variableText(i18n.language," in a template to insert a value. Removing a variable removes its default, not its placeholders."," בתבנית להוספת ערך. הסרת משתנה מסירה את ברירת המחדל, אך לא את המציינים בתבנית."," στο πρότυπο για εισαγωγή τιμής. Η αφαίρεση μεταβλητής αφαιρεί την προεπιλογή, όχι τα πεδία στο πρότυπο.")}</p></>}
    <InboundTriggerEditor key={id} value={trigger} onChange={setTrigger} templates={templates} fallback={fallback} defaults={defaults} onDefault={(key,value)=>setDefaults(old=>({...old,[key]:value}))} optOutLine={lang=>displayedOptOutLine(optOutLines,optOutDefaults.data,lang,fallback)} standardOptOutLine={lang=>optOutDefault(optOutDefaults.data,lang,fallback)?.text} optOutKeywords={lang=>displayedOptOutKeywords(optOutLines,optOutDefaults.data,parseOptOutKeywords(optOutKeywords),lang,fallback)} readOnly={!editable} mediaPolicy={mediaPolicy} mediaPolicyLoading={mediaPolicyQuery.loading} mediaReviewScope={JSON.stringify([id,query.data.contentRevision])} mediaReviewDisabled={!editable||busy} onMediaPending={(lang,pending)=>updateMediaPending("inbound:"+lang,pending)}/>
    {[...new Set([...Object.keys(trigger?.templates??{}),...Object.keys(optOutLines),...Object.keys(optOutKeywords),...extraOptOutLanguages])]
      .filter(lang=>!Object.prototype.hasOwnProperty.call(templates,lang)).map(lang=><div key={lang} className="space-y-2 rounded border p-3"><h4 className="font-medium">{tr("Additional opt-out language","שפה נוספת להסרה","Πρόσθετη γλώσσα εξαίρεσης")} ({lang})</h4>
        <CampaignOptOutLineField language={lang} value={displayedOptOutLine(optOutLines,optOutDefaults.data,lang,fallback)} defaultUnavailable={optOutDefaults.isError&&!Object.prototype.hasOwnProperty.call(optOutLines,lang)} onChange={value=>setOptOutLines(old=>({...old,[lang]:value}))}/>
        <CampaignOptOutKeywordsField language={lang} value={optOutKeywords[lang]??""} defaultKeyword={optOutDefault(optOutDefaults.data,lang,fallback)?.keyword} onChange={value=>setOptOutKeywords(old=>({...old,[lang]:value}))}/>
        {editable&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" onClick={()=>{
          setOptOutLines(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==lang)));
          setOptOutKeywords(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==lang)));
          setExtraOptOutLanguages(old=>old.filter(key=>key!==lang));
        }}>{tr("Reset opt-out settings for this language","איפוס הגדרות הסרה לשפה זו","Επαναφορά ρυθμίσεων εξαίρεσης για αυτή τη γλώσσα")}</Button>}
      </div>)}
    {editable&&<div className="flex min-w-0 flex-wrap items-end gap-2">
      <label className="grid min-w-0 gap-1">{tr("Additional opt-out language code","קוד שפה נוספת להסרה","Κωδικός πρόσθετης γλώσσας εξαίρεσης")}
        <input className={field} dir="ltr" value={newOptOutLanguage} onChange={event=>setNewOptOutLanguage(event.target.value.trim().toLowerCase())}/>
      </label>
      <Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" disabled={!validLanguage(newOptOutLanguage)||[...Object.keys(templates),...Object.keys(trigger?.templates??{}),...Object.keys(optOutLines),...Object.keys(optOutKeywords),...extraOptOutLanguages].includes(newOptOutLanguage)}
        onClick={()=>{setExtraOptOutLanguages(old=>[...old,newOptOutLanguage]);setNewOptOutLanguage("");}}>{tr("Add opt-out language","הוספת שפת הסרה","Προσθήκη γλώσσας εξαίρεσης")}</Button>
    </div>}
    <details><summary className="min-h-11 cursor-pointer py-3">{tr("Advanced campaign settings","הגדרות קמפיין מתקדמות","Προχωρημένες ρυθμίσεις καμπάνιας")}</summary><p className="text-sm">{tr("These JSON fields are an advanced view of the same settings. Use the form above to edit outcome statuses already in use.","שדות ה־JSON הם תצוגה מתקדמת של אותן הגדרות. ערכו סטטוסים שכבר בשימוש באמצעות הטופס שלמעלה.","Τα πεδία JSON είναι μια προχωρημένη προβολή των ίδιων ρυθμίσεων. Χρησιμοποιήστε την παραπάνω φόρμα για καταστάσεις που έχουν ήδη χρησιμοποιηθεί.")}</p>{Object.entries(advanced).map(([key,value])=><label key={key} className="grid gap-1">{({audience:tr("Audience","קהל יעד","Κοινό"),participatingInstances:tr("Participating numbers","מספרים משתתפים","Συμμετέχοντες αριθμοί"),routingRules:tr("Routing rules","כללי ניתוב","Κανόνες δρομολόγησης"),outcomeStatuses:tr("Outcome statuses","סטטוסים לטיפול","Καταστάσεις αποτελέσματος")} as Record<string,string>)[key]??tr("Configuration","הגדרה","Ρύθμιση")}<textarea dir="ltr" className={field+" text-left font-mono"} rows={4} disabled={key==="outcomeStatuses"&&(lockedOutcomeStatusIds===null||lockedOutcomeStatusIds.length>0)} value={value} onChange={e=>setAdvanced(old=>({...old,[key]:e.target.value}))}/></label>)}</details>
    <fieldset className="space-y-2 rounded border p-3"><legend>{tr("Webhook","Webhook","Webhook")}</legend>
      {query.data.webhook?.configured?<><label className="grid min-w-0 gap-1">{tr("Current webhook URL","כתובת Webhook שמורה","Τρέχον URL webhook")}<input className={field} readOnly dir="ltr" value={query.data.webhook.targetUrl}/></label>
        <p>{tr("Signing secret is configured but never displayed. To change it, enter a replacement.","מפתח החתימה מוגדר אך לא מוצג. לשינוי יש להזין מפתח חדש.","Το μυστικό υπογραφής έχει οριστεί αλλά δεν εμφανίζεται ποτέ. Για αλλαγή, εισαγάγετε νέο μυστικό.")}</p></>:
        <p>{tr("No webhook is configured.","לא הוגדר Webhook.","Δεν έχει ρυθμιστεί webhook.")}</p>}
      {editable&&<><label className="grid min-w-0 gap-1">{tr("Action","פעולה","Ενέργεια")}<select aria-label={tr("Action","פעולה","Ενέργεια")} className={field} value={webhookMode} onChange={e=>setWebhookMode(e.target.value as WebhookMode)}><option value="keep">{tr("Keep current","שמירת הקיים","Διατήρηση υπάρχοντος")}</option><option value="replace">{tr("Set or replace","הגדרה או החלפה","Ορισμός ή αντικατάσταση")}</option><option value="remove">{tr("Remove","הסרה","Αφαίρεση")}</option></select></label>{webhookMode==="replace"&&<><label className="grid gap-1">{tr("Webhook URL","כתובת Webhook","URL webhook")}<input className={field} value={webhookUrl} onChange={e=>setWebhookUrl(e.target.value)}/></label><label className="grid gap-1">{tr("New signing secret","מפתח חתימה חדש","Νέο μυστικό υπογραφής")}<input type="password" autoComplete="new-password" className={field} value={webhookSecret} onChange={e=>setWebhookSecret(e.target.value)}/></label></>}</>}</fieldset>
    {anyMediaPending&&editable&&<p role="status" className="text-sm">{tr("Upload and verify selected media files, or cancel their selection, before saving.","העלו ואמתו את קובצי המדיה שנבחרו, או בטלו את הבחירה, לפני השמירה.","Μεταφορτώστε και επαληθεύστε τα επιλεγμένα αρχεία πολυμέσων ή ακυρώστε την επιλογή πριν αποθηκεύσετε.")}</p>}
    {!valid&&editable&&<p role="status">{tr("Complete the required campaign values and check that advanced settings are valid.","השלימו את ערכי החובה של הקמפיין ובדקו שההגדרות המתקדמות תקינות.","Συμπληρώστε τις υποχρεωτικές τιμές της καμπάνιας και ελέγξτε τις προχωρημένες ρυθμίσεις.")}</p>}
    </fieldset>}<div className="flex flex-wrap gap-2">
      {needReadback&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" disabled={busy} onClick={reloadSettings}>{tr("Reload saved settings","טעינת ההגדרות השמורות","Επαναφόρτωση αποθηκευμένων ρυθμίσεων")}</Button>}
      {editable&&<Button type="button" className="min-h-11 max-w-full whitespace-normal" disabled={!valid||busy||needReadback} onClick={save}>{tr("Save changes","שמירת שינויים","Αποθήκευση αλλαγών")}</Button>}
      <Button type="button" className="min-h-11 max-w-full whitespace-normal" variant="outline" disabled={busy||needReadback} onClick={()=>{setEditing(false);setWebhookSecret("");}}>{editable?tr("Cancel edit","ביטול עריכה","Ακύρωση επεξεργασίας"):tr("Close settings","סגירת הגדרות","Κλείσιμο ρυθμίσεων")}</Button>
    </div></>}</>}
  </section>;
}

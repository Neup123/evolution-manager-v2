import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiGlobal } from "@/lib/queries/api";
import { formatCampaignDateTime } from "./campaign-date";
import { thresholdPercentValid } from "@/lib/opt-out-threshold";

type Stamp={generation:string;observedAt:string;legacyUntracked?:boolean;active?:boolean};
type Pause={generation:string;pausedAt:string;threshold:number;numerator:number;denominator:number};
type ThresholdSource="number"|"campaign"|"default";
type AdvisoryReason="unmatched_suppression"|"insufficient_evidence"|"uncertain_delivery"|"unattributed_opt_out";
const advisoryCodes:AdvisoryReason[]=["unmatched_suppression","insufficient_evidence","uncertain_delivery","unattributed_opt_out"];
type NumberState={instanceId:string;name:string;decision:"allowed"|"hold"|"paused";reason:string;
  numberThreshold?:number|null;numberThresholdSource?:"number"|"default"|null;
  threshold?:number|null;thresholdSource?:ThresholdSource|null;numerator?:number;denominator?:number;
  advisoryReasons?:AdvisoryReason[];optOutEvidenceCount?:number;unmatchedSuppressions?:number;
  unattributedObservations?:number;unresolvedIdentityObservations?:number;
  optOutTag?:{id:"campaign-opt-out";type:"internal";recipientCount:number};
  pause?:Pause;hold?:Stamp;globalHold?:Stamp};
type Overview={campaignId?:string;globalHold?:Stamp;numbers:NumberState[]};
type Observation={id:string;messageId?:string;jid?:string;jidAlt?:string;occurredAt?:string;observedAt:string;messageText:string;candidates:{id:string;instanceName:string}[]};
type FollowUp={campaignId:string;campaignName:string;parentCampaignId:string;phone:string;reason:"replied"|"unavailable"};
type Review={kind:"sender";instanceId:string;name:string;target:"pause"|"unattributed"|"assessment";generation:string;action:"keep"|"release"}|{kind:"followup";item:FollowUp;action:"keep"|"skip"};
type Audit={action:string;operator:string;evidence:string;recordedAt:string;target?:string;outcome?:string};
const field="min-w-0 w-full rounded border bg-background p-2";

export function OperatorProtection({campaignId,campaignName,campaignStateLabel}:{campaignId?:string;campaignName?:string;campaignStateLabel?:string}={}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.toLowerCase().startsWith("he")?he:i18n.language.toLowerCase().startsWith("el")?el:en;
  const [open,setOpen]=useState(false); const [review,setReview]=useState<Review|null>(null); const [operator,setOperator]=useState(""); const [evidence,setEvidence]=useState(""); const [verified,setVerified]=useState(false); const [busy,setBusy]=useState(false); const [notice,setNotice]=useState("");
  const [audit,setAudit]=useState<Audit[]|null>(null);
  const [falsePositive,setFalsePositive]=useState<{observationId:string;archiveRecordId:string}|null>(null);
  const [falsePositiveVerified,setFalsePositiveVerified]=useState(false);
  const [reference,setReference]=useState("");
  const [referenceVerified,setReferenceVerified]=useState(false);
  const numbers=useQuery({queryKey:["campaign-sender-protection",campaignId??null],enabled:open,retry:false,queryFn:async()=>{
    const {data}=await apiGlobal.get("/campaigns/operator/sender-protection",campaignId?{params:{campaignId}}:undefined);
    if(!Array.isArray(data?.numbers)||!data.numbers.every((item:unknown)=>{
      const row=item as Partial<NumberState>|null;
      return row&&typeof row.instanceId==="string"&&typeof row.name==="string"&&typeof row.reason==="string"&&
        (row.decision==="allowed"||row.decision==="hold"||row.decision==="paused");
    }))throw new Error("Invalid sender protection");
    // A selected-campaign response must identify that exact campaign; old
    // unscoped servers cannot silently pass as campaign-effective source.
    if(campaignId?data.campaignId!==campaignId:data.campaignId!==undefined&&data.campaignId!==null)
      throw new Error("Sender protection scope not confirmed");
    return data as Overview;
  }});
  const overview=numbers.isError||numbers.isFetching?undefined:numbers.data;
  const followups=useQuery({queryKey:["campaign-follow-up-review"],enabled:open,retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/operator/follow-ups");return data as FollowUp[];}});
  const holdReview=review?.kind==="sender"&&review.target==="unattributed"?review:null;
  const observations=useQuery({queryKey:["campaign-unattributed-observations",holdReview?.instanceId],enabled:!!holdReview,retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/operator/unattributed-observations",{params:{instanceId:holdReview!.instanceId}});return data as Observation[];}});
  const legacyHold=holdReview&&(holdReview.instanceId===""?numbers.data?.globalHold?.legacyUntracked:numbers.data?.numbers.find(n=>n.instanceId===holdReview.instanceId)?.hold?.legacyUntracked);
  async function attachEvidence(observationId?:string,keep=false){if(!holdReview||busy||!operator.trim()||evidence.trim().length<10||(!keep&&(!reference.trim()||!referenceVerified)))return;setBusy(true);setNotice("");try{await apiGlobal.post("/campaigns/operator/unattributed-observations/evidence",{instanceId:holdReview.instanceId,generation:holdReview.generation,...(observationId?{observationId}:{}),reference:reference.trim(),operator:operator.trim(),evidence:evidence.trim(),...(keep?{action:"keep"}:{independentlyVerified:true})});setReview(null);setReference("");setReferenceVerified(false);setNotice(keep?tr("Observation kept; the hold remains in force.","האירוע נשאר בעיכוב; העיכוב עדיין בתוקף.","Το συμβάν διατηρήθηκε· η αναμονή παραμένει."):tr("Evidence reference recorded; the hold remains in force.","ההפניה לראיות נשמרה; העיכוב נשאר בתוקף.","Η αναφορά στοιχείων καταγράφηκε· η αναμονή παραμένει."));await numbers.refetch();}catch{setNotice(tr("Evidence was not recorded; reload the hold and review again.","הראיה לא נשמרה; רעננו את העיכוב ובדקו שוב.","Τα στοιχεία δεν καταγράφηκαν· ανανεώστε την αναμονή και ελέγξτε ξανά."));await numbers.refetch();}finally{setBusy(false);}}
  async function reconcile(observationId:string,archiveRecordId:string,isFalsePositive=false){if(!holdReview||busy||!operator.trim()||evidence.trim().length<10||(isFalsePositive&&!falsePositiveVerified))return;setBusy(true);setNotice("");try{await apiGlobal.post("/campaigns/operator/unattributed-observations/reconcile",{instanceId:holdReview.instanceId,generation:holdReview.generation,observationId,archiveRecordId,operator:operator.trim(),evidence:evidence.trim(),...(isFalsePositive?{resolution:"false_positive",verifiedFalsePositive:true}:{})});setFalsePositive(null);setFalsePositiveVerified(false);setNotice(tr("Evidence reconciled; remaining holds and number limits still apply.","הראיות הותאמו; יתר העיכובים ומגבלות המספר עדיין חלים.","Τα στοιχεία συμφωνήθηκαν· οι υπόλοιπες αναμονές και τα όρια αριθμού ισχύουν."));setReview(null);await Promise.all([numbers.refetch(),followups.refetch()]);}catch{setNotice(tr("Evidence did not match or this review is stale. Reload and keep the hold.","הראיות לא התאימו או שהבדיקה התיישנה. רעננו והשאירו את העיכוב.","Τα στοιχεία δεν ταυτίστηκαν ή ο έλεγχος είναι παρωχημένος. Ανανεώστε και διατηρήστε την αναμονή."));await numbers.refetch();}finally{setBusy(false);}}
  const label=(reason:string)=>({
    legacy_evidence_required:tr("Attach independently reviewed legacy evidence first","יש לצרף תחילה ראיות ישנות שנבדקו עצמאית","Επισυνάψτε πρώτα ανεξάρτητα ελεγμένα παλαιά στοιχεία"),
    legacy_conflicting_opt_out_evidence:tr("Conflicting opt-out evidence keeps this hold","ראיות סותרות לבקשת הסרה משאירות את העיכוב","Αντικρουόμενα στοιχεία εξαίρεσης διατηρούν την αναμονή"),
    observations_unresolved:tr("Unresolved observations keep this hold","אירועים שטרם נבדקו משאירים את העיכוב","Μη επιλυμένα συμβάντα διατηρούν την αναμονή"),
    threshold_crossed:tr("Opt-out threshold crossed","סף ההסרה נחצה","Υπέρβαση ορίου εξαιρέσεων"),
    unattributed_opt_out:tr("Unattributed opt-out","הסרה ללא שיוך","Εξαίρεση χωρίς ταυτοποίηση"),
    unattributed_identity_unresolved:tr("Unresolved opt-out identity evidence","טרם אומתה זהות בראיות ההסרה","Ανεπίλυτα στοιχεία ταυτότητας εξαίρεσης"),
    unmatched_suppression:tr("Suppression without sender evidence","הסרה ללא ראיות למספר","Εξαίρεση χωρίς στοιχεία αποστολέα"),
    uncertain_delivery:tr("Delivery is uncertain","תוצאת השליחה אינה ידועה","Αβέβαιη παράδοση"),
    insufficient_evidence:tr("Insufficient receipt or identity evidence","חסרות ראיות מסירה או זהות","Ανεπαρκή στοιχεία παράδοσης ή ταυτότητας"),
    number_threshold_missing:tr("Number threshold is missing","חסר סף למספר","Λείπει όριο αριθμού"),
    invalid_threshold:tr("Invalid configured opt-out threshold","סף ההסרה שהוגדר אינו תקין","Μη έγκυρο καθορισμένο όριο εξαιρέσεων"),
    missing_opt_out_history:tr("Opt-out history is missing","חסר היסטוריית הסרות","Λείπει ιστορικό εξαιρέσεων"),
    below_threshold:tr("Below threshold","מתחת לסף","Κάτω από το όριο"),
    no_opt_outs:tr("No recorded opt-outs","לא נרשמו הסרות","Δεν καταγράφηκαν εξαιρέσεις"),
    replied:tr("Recipient replied","הנמען השיב","Ο παραλήπτης απάντησε"),
    unavailable:tr("Reply evidence unavailable","ראיות התשובה אינן זמינות","Μη διαθέσιμα στοιχεία απάντησης"),
  } as Record<string,string>)[reason]??tr("Reason unavailable","הסיבה אינה זמינה","Η αιτία δεν είναι διαθέσιμη");
  const percent=(value:unknown)=>thresholdPercentValid(value)?new Intl.NumberFormat(tr("en-US","he","el"),{maximumSignificantDigits:21}).format(value)+"%":
    tr("Unavailable","לא זמין","Μη διαθέσιμο");
  const sourceLabel=(source:ThresholdSource)=>source==="number"?tr("Number policy","מדיניות המספר","Πολιτική αριθμού"):
    source==="campaign"?tr("Campaign (stricter)","קמפיין (מחמיר יותר)","Καμπάνια (αυστηρότερη)"):tr("Default","ברירת מחדל","Προεπιλογή");
  const sourceTitle=tr("Source:","מקור:","Πηγή:");
  const decisionLabel=(n:NumberState)=>n.decision==="allowed"?tr("Allowed","מותרת","Επιτρέπεται"):
    n.decision==="hold"?tr("On hold","בהשהיה","Σε αναμονή"):
      n.pause?tr("Paused","מושהית","Σε παύση"):tr("Pause required","נדרשת השהיה","Απαιτείται παύση");
  const validNumber=(n:NumberState)=>thresholdPercentValid(n.numberThreshold)&&(n.numberThresholdSource==="number"||n.numberThresholdSource==="default");
  const validEffective=(n:NumberState)=>thresholdPercentValid(n.threshold)&&validNumber(n)&&(
    n.thresholdSource==="campaign"?!!campaignId&&n.threshold<n.numberThreshold!:
      (n.thresholdSource==="number"||n.thresholdSource==="default")&&n.thresholdSource===n.numberThresholdSource&&n.threshold===n.numberThreshold);
  const knownRatio=(n:NumberState)=>Number.isSafeInteger(n.numerator)&&Number.isSafeInteger(n.denominator)&&
    n.numerator!>=0&&n.denominator!>0&&n.numerator!<=n.denominator!;
  const evidenceAdvisories=(n:NumberState)=>[...new Set([
    ...(Array.isArray(n.advisoryReasons)?n.advisoryReasons.filter(reason=>advisoryCodes.includes(reason)):[]),
    ...(n.decision==="allowed"&&advisoryCodes.includes(n.reason as AdvisoryReason)?[n.reason as AdvisoryReason]:[])
  ])];
  // New API fields are authoritative even when another condition (e.g. a
  // durable percentage pause) is primary. Old servers only emitted true holds.
  // Never infer an active hold from historical metadata on an allowed row.
  const activeStamp=(stamp:Stamp|undefined,legacyActive:boolean)=>!!stamp&&
    (stamp.active===true||(stamp.active===undefined&&legacyActive));
  const globalActive=activeStamp(overview?.globalHold,!!overview?.numbers.some(n=>n.decision!=="allowed"));
  const knownCount=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
  const count=(value:number)=>new Intl.NumberFormat(tr("en-US","he","el")).format(value);
  const knownTag=(n:NumberState):n is NumberState&{optOutTag:NonNullable<NumberState["optOutTag"]>}=>
    n.optOutTag?.id==="campaign-opt-out"&&n.optOutTag.type==="internal"&&knownCount(n.optOutTag.recipientCount);
  const measuredRate=(n:NumberState)=>{
    const value=n.numerator!/n.denominator!*100;
    const shown=new Intl.NumberFormat(tr("en-US","he","el"),{maximumFractionDigits:2});
    if(value>0&&value<0.01)return "< "+shown.format(0.01)+"%";
    return (Math.abs(Math.round(value*100)/100-value)>Number.EPSILON?"≈ ":"")+shown.format(value)+"%";
  };
  const reviewLabel = (value:string) => ({
    keep:tr("Keep","השארה","Διατήρηση"),
    release:tr("Release","שחרור","Άρση"),
    skip:tr("Skip","דילוג","Παράλειψη"),
    kept:tr("Kept","נשאר","Διατηρήθηκε"),
    released:tr("Released","שוחרר","Άρθηκε"),
    skipped:tr("Skipped","דולג","Παραλείφθηκε"),
    blocked:tr("Blocked","נחסם","Αποκλείστηκε"),
    reconciled:tr("Reconciled","הותאם","Συμφωνήθηκε"),
    evidence_attached:tr("Evidence attached","ראיה צורפה","Επισυνάφθηκαν στοιχεία"),
  } as Record<string,string>)[value]??(value||tr("Unreported action","פעולה לא מדווחת","Μη αναφερόμενη ενέργεια"));
  function select(value:Review|null){setReview(value);setOperator("");setEvidence("");setVerified(false);setFalsePositive(null);setFalsePositiveVerified(false);setReference("");setReferenceVerified(false);setNotice("");setAudit(null);}
  async function showAudit(value:Review){setNotice("");try{const {data}=value.kind==="sender"?await apiGlobal.get("/campaigns/operator/sender-protection/audit",{params:{instanceId:value.instanceId}}):await apiGlobal.get("/campaigns/operator/follow-ups/audit",{params:{campaignId:value.item.campaignId,phone:value.item.phone}});setAudit(data);}catch{setNotice(tr("Could not load the audit history.","לא ניתן לטעון את היסטוריית הבדיקה.","Δεν ήταν δυνατή η φόρτωση ιστορικού."));}}
  async function submit(){if(!review||busy||!operator.trim()||evidence.trim().length<10)return;if(review.kind==="sender"&&review.target==="unattributed"&&review.action==="release"&&!verified)return;
    setBusy(true);setNotice("");try{
      const payload=review.kind==="sender"?{instanceId:review.instanceId,target:review.target,action:review.action,generation:review.generation,operator:operator.trim(),evidence:evidence.trim(),...(review.target==="unattributed"&&review.action==="release"?{verifiedFalsePositive:verified}:{})}:{campaignId:review.item.campaignId,phone:review.item.phone,action:review.action,operator:operator.trim(),evidence:evidence.trim()};
      const {data}=await apiGlobal.post(review.kind==="sender"?"/campaigns/operator/sender-protection/resolve":"/campaigns/operator/follow-ups/resolve",payload);
      setNotice(tr("Recorded:","נרשם:","Καταγράφηκε:")+" "+reviewLabel(String(data.outcome??"")));setReview(null);await Promise.all([numbers.refetch(),followups.refetch()]);
    }catch(error){const response=(error as {response?:{data?:{outcome?:string;reason?:string}}})?.response?.data;setNotice(tr("Action not applied:","הפעולה לא בוצעה:","Η ενέργεια δεν εφαρμόστηκε:")+" "+label(response?.reason??response?.outcome??"unavailable"));await Promise.all([numbers.refetch(),followups.refetch()]);}finally{setBusy(false);}}
  return <section aria-label={tr("Safety review","בדיקת בטיחות","Έλεγχος ασφάλειας")} className="space-y-3 rounded border p-3">
    <button type="button" className="min-h-11 font-semibold" aria-expanded={open} disabled={busy} onClick={()=>{if(open)select(null);setOpen(!open);}}>{tr("Review number holds and follow-ups","בדיקת השהיות מספרים והודעות המשך","Έλεγχος παύσεων αριθμών και συνεχειών")}</button>
    {open&&<div className="space-y-4">
      <p className="text-sm">{tr("Review independent evidence before making a change. Releasing a pause is blocked while any applicable threshold still applies. A skipped follow-up will not be sent.","בדקו ראיות עצמאיות לפני שינוי. שחרור השהיה נחסם כל עוד סף כלשהו עדיין חל. הודעת המשך שסומנה לדילוג לא תישלח.","Ελέγξτε ανεξάρτητα στοιχεία πριν από αλλαγή. Η άρση παύσης εμποδίζεται όσο ισχύει όριο. Μια συνέχεια που παραλείπεται δεν θα σταλεί.")}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm break-words" data-sender-protection-scope>
        <p>{campaignId?<>{tr("Selected campaign:","הקמפיין שנבחר:","Επιλεγμένη καμπάνια:")} <bdi dir="auto">{campaignName||tr("Current selection","הבחירה הנוכחית","Τρέχουσα επιλογή")}</bdi></>:tr("Number thresholds (no campaign selected)","ספי המספרים (לא נבחר קמפיין)","Όρια αριθμών (δεν έχει επιλεγεί καμπάνια)")}</p>
        {campaignId&&<p data-selected-campaign-state>{tr("Campaign state:","מצב הקמפיין:","Κατάσταση καμπάνιας:")} {campaignStateLabel??tr("Unknown","לא ידוע","Άγνωστη")}</p>}
      </div>
      <p className="text-sm text-muted-foreground">{tr("These protections apply to automated campaign sending and ordinary outbound sends. Only an authorized manual campaign reply is checked separately; all other number and recipient limits still apply.","ההגנות חלות על שליחה אוטומטית של קמפיינים ועל שליחות יוצאות רגילות. רק תשובת קמפיין ידנית מורשית נבדקת בנפרד; כל יתר מגבלות המספר והנמען ממשיכות לחול.","Οι προστασίες αυτές ισχύουν για την αυτόματη αποστολή καμπάνιας και τις συνήθεις εξερχόμενες αποστολές. Μόνο μια εξουσιοδοτημένη χειροκίνητη απάντηση καμπάνιας ελέγχεται χωριστά· όλα τα άλλα όρια αριθμού και παραλήπτη ισχύουν.")}</p>
      <p className="text-sm text-muted-foreground">{tr("The campaign opt-out tag is an internal sender-scoped record, not a WhatsApp label or provider block. Allowed protection status does not mean every send is eligible.","תג ההסרה מקמפיין הוא רישום פנימי המשויך למספר השולח, לא תווית או חסימה בוואטסאפ. מצב הגנה מותר אינו אומר שכל שליחה כשירה.","Η ετικέτα εξαίρεσης καμπάνιας είναι εσωτερική εγγραφή ανά αριθμό αποστολής, όχι ετικέτα ή αποκλεισμός του WhatsApp. Η επιτρεπόμενη κατάσταση προστασίας δεν σημαίνει ότι κάθε αποστολή είναι επιλέξιμη.")}</p>
      {!notice&&(numbers.isFetching||followups.isLoading)&&<p role="status">{tr("Loading…","טוען…","Φόρτωση…")}</p>}
      {(numbers.isError||followups.isError)&&<p role="alert">{tr("Safety review could not be loaded.","לא ניתן לטעון את בדיקת הבטיחות.","Δεν ήταν δυνατή η φόρτωση του ελέγχου.")}</p>}
      {overview?.globalHold&&<article className="space-y-2 rounded border p-3" data-global-identity-hold={globalActive?"active":"historical"}>
        <h4 className="font-semibold">{globalActive?(overview.globalHold.active===undefined?
          tr("Unattributed sender: all numbers held","שולח לא מזוהה: כל המספרים מושהים","Μη ταυτοποιημένος αποστολέας: όλοι οι αριθμοί σε αναμονή"):
          tr("Unresolved opt-out identity: number-wide hold","זהות לא מאומתת בבקשת הסרה: עיכוב מספרים","Ανεπίλυτη ταυτότητα εξαίρεσης: αναμονή αριθμών")):
          tr("Stored unattributed opt-out evidence (not a current hold)","ראיות הסרה ללא שיוך שנשמרו (לא עיכוב פעיל)","Αποθηκευμένα μη συσχετισμένα στοιχεία εξαίρεσης (όχι τρέχουσα αναμονή)")}</h4>
        <p><bdi className="whitespace-nowrap">{formatCampaignDateTime(overview.globalHold.observedAt,i18n.language)}</bdi></p>
        {globalActive&&<div className="flex flex-wrap gap-2">{(["keep","release"] as const).map(action=><button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:"",name:tr("All numbers","כל המספרים","Όλοι οι αριθμοί"),target:"unattributed",generation:overview!.globalHold!.generation,action})}>{action==="keep"?tr("Review keep","בדיקת השארה","Έλεγχος διατήρησης"):tr("Review release","בדיקת שחרור","Έλεγχος άρσης")}</button>)}</div>}
      </article>}
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">{tr("Numbers","מספרים","Αριθμοί")}</h4>
        <button type="button" className="min-h-11 rounded border px-3 text-sm" disabled={busy||numbers.isFetching} onClick={()=>{select(null);numbers.refetch();}}>{tr("Refresh thresholds","רענון הספים","Ανανέωση ορίων")}</button></div>
      {overview&&<div className="grid min-w-0 gap-3 lg:grid-cols-2" data-sender-protection-numbers>{overview.numbers.map(n=>{
        const effective=validEffective(n);
        const baseline=validNumber(n);
        const advisories=evidenceAdvisories(n);
        const rowHoldActive=activeStamp(n.hold,n.decision!=="allowed");
        const rowGlobalActive=activeStamp(n.globalHold,n.decision!=="allowed");
        const evidenceCounts=[
          {key:"attributed",value:n.optOutEvidenceCount,label:tr("Attributed opt-out evidence records","רשומות ראיות הסרה משויכות","Εγγραφές συσχετισμένων στοιχείων εξαίρεσης")},
          {key:"unmatched",value:n.unmatchedSuppressions,label:tr("Matched suppressions missing attributed opt-out evidence","רשומות הסרה תואמות ללא ראיית הסרה משויכת","Αντιστοιχισμένες εξαιρέσεις χωρίς συσχετισμένα στοιχεία")},
          {key:"unattributed",value:n.unattributedObservations,label:tr("Unattributed observations pending review","אירועים לא משויכים הממתינים לבדיקה","Μη συσχετισμένα συμβάντα σε αναμονή ελέγχου")},
          {key:"unresolved",value:n.unresolvedIdentityObservations,label:tr("Observations with unresolved recipient identity","אירועים עם זהות נמען שטרם אומתה","Συμβάντα με ανεπίλυτη ταυτότητα παραλήπτη")},
        ].filter(entry=>knownCount(entry.value));
        return <article key={n.instanceId} className="min-w-0 space-y-2 rounded border p-3" data-sender-protection-card>
          <p className="break-words font-medium"><bdi dir="auto">{n.name}</bdi></p>
          <p className="text-sm font-medium">{tr("Automated campaign sending","שליחת קמפיינים אוטומטית","Αυτόματη αποστολή καμπάνιας")}: {decisionLabel(n)}</p>
          <p className="text-sm" data-sender-protection-reason>{label(n.reason)}</p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm" data-campaign-optout-tag>
            <span className="rounded border bg-muted/40 px-2 py-1 font-medium">{tr("Campaign opt-out tag (internal)","תג הסרה מקמפיין (פנימי)","Ετικέτα εξαίρεσης καμπάνιας (εσωτερική)")}</span>
            <span>{knownTag(n)?<>{tr("Tagged recipients:","נמענים מתויגים:","Παραλήπτες με ετικέτα:")} <bdi dir="ltr">{count(n.optOutTag.recipientCount)}</bdi></>:
              tr("Tag count unavailable","מספר המתויגים אינו זמין","Το πλήθος ετικετών δεν είναι διαθέσιμο")}</span>
          </div>
          <dl className="min-w-0 space-y-1 text-sm">
            <div className="flex flex-wrap gap-x-2 gap-y-1" data-effective-optout-threshold>
              <dt>{tr("Effective opt-out threshold","סף ההסרה בפועל","Πραγματικό όριο εξαιρέσεων")}:</dt>
              <dd className="font-semibold"><bdi dir={effective?"ltr":"auto"} className="break-all">{percent(effective?n.threshold:null)}</bdi></dd>
              {effective&&<dd>{sourceTitle} {sourceLabel(n.thresholdSource!)}</dd>}
            </div>
            {campaignId&&<div className="flex flex-wrap gap-x-2 gap-y-1 text-muted-foreground" data-number-optout-threshold>
              <dt>{tr("Number threshold","סף המספר","Όριο αριθμού")}:</dt>
              <dd><bdi dir={baseline?"ltr":"auto"} className="break-all">{percent(baseline?n.numberThreshold:null)}</bdi></dd>
              {baseline&&<dd>{sourceTitle} {sourceLabel(n.numberThresholdSource!)}</dd>}
            </div>}
            {knownRatio(n)&&<div className="flex flex-wrap gap-x-2 text-muted-foreground" data-sender-protection-ratio>
              <dt>{tr("Opt-outs in the current assessment","הסרות בבדיקה הנוכחית","Εξαιρέσεις στην τρέχουσα αξιολόγηση")}:</dt>
              <dd><bdi dir="ltr">{count(n.numerator!)} / {count(n.denominator!)}</bdi> · <bdi dir="ltr">{measuredRate(n)}</bdi></dd>
            </div>}
            {evidenceCounts.map(entry=><div key={entry.key} className="flex flex-wrap gap-x-2 gap-y-1 text-muted-foreground" data-sender-evidence-count={entry.key}>
              <dt>{entry.label}:</dt><dd><bdi dir="ltr">{count(entry.value!)}</bdi></dd>
            </div>)}
            {n.pause&&<div className="flex flex-wrap gap-x-2 gap-y-1 text-muted-foreground" data-historical-optout-threshold>
              <dt>{tr("Threshold when paused","הסף בזמן ההשהיה","Όριο κατά την παύση")}:</dt>
              <dd><bdi dir="ltr" className="break-all">{percent(n.pause.threshold)}</bdi> · <bdi dir="ltr">{n.pause.numerator}/{n.pause.denominator}</bdi></dd>
            </div>}
          </dl>
          {n.decision==="paused"&&!n.pause&&<p className="text-sm text-muted-foreground">{tr("The current assessment requires a pause. This read has not recorded a durable pause; no release action is available for this assessment.","הבדיקה הנוכחית מחייבת השהיה. הקריאה הזו לא רשמה השהיה קבועה; אין אפשרות שחרור לבדיקה זו.","Η τρέχουσα αξιολόγηση απαιτεί παύση. Αυτή η ανάγνωση δεν έχει καταγράψει μόνιμη παύση· δεν διατίθεται ενέργεια άρσης για αυτή την αξιολόγηση.")}</p>}
          {advisories.length>0&&<div data-sender-protection-advisory className="space-y-1 rounded border border-amber-600 dark:border-amber-400 bg-background p-2 text-sm text-foreground">
            <p className="font-medium">{n.decision==="allowed"?tr("Evidence advisory — not a pause","אזהרת ראיות — לא השהיה","Επισήμανση στοιχείων — όχι παύση"):
              tr("Separate evidence advisory","אזהרת ראיות נפרדת","Ξεχωριστή επισήμανση στοιχείων")}</p>
            {advisories.some(reason=>reason!==n.reason)&&<ul className="list-disc ps-4">{advisories.filter(reason=>reason!==n.reason).map(reason=><li key={reason}>{label(reason)}</li>)}</ul>}
            {!knownRatio(n)&&<p data-sender-protection-rate-unavailable>{tr("A reliable opt-out rate cannot currently be calculated.","לא ניתן לחשב כעת שיעור הסרות מהימן.","Δεν μπορεί να υπολογιστεί τώρα αξιόπιστο ποσοστό εξαιρέσεων.")}</p>}
            {evidenceCounts.length>0?<p>{tr("Evidence counts are records, not the measured recipient ratio.","ספירות הראיות הן רשומות, לא יחס הנמענים שנמדד.","Τα πλήθη στοιχείων αφορούν εγγραφές, όχι την αναλογία παραληπτών που μετρήθηκε.")}</p>:
              <p>{tr("Evidence counts unavailable.","ספירות הראיות אינן זמינות.","Τα πλήθη στοιχείων δεν είναι διαθέσιμα.")}</p>}
            <p>{tr("These advisories do not by themselves pause a number. Individual recipient opt-outs and all other safety, capacity and campaign limits still apply.","אזהרות אלו כשלעצמן אינן משהות מספר. בקשות ההסרה של כל נמען וכל יתר מגבלות הבטיחות, הקיבולת והקמפיין ממשיכות לחול.","Αυτές οι επισημάνσεις δεν παύουν από μόνες τους έναν αριθμό. Οι εξαιρέσεις κάθε παραλήπτη και όλα τα άλλα όρια ασφάλειας, χωρητικότητας και καμπάνιας εξακολουθούν να ισχύουν.")}</p>
          </div>}
          {n.reason==="unmatched_suppression"&&n.decision==="hold"&&<p className="text-sm">
            {tr("This evidence hold cannot be released here. Resolve the missing sender evidence first; recipient opt-outs remain in force.","לא ניתן לשחרר כאן את העיכוב הזה. תחילה יש לברר את הראיות החסרות למספר השולח; בקשות ההסרה של הנמענים נשארות בתוקף.","Αυτή η αναμονή στοιχείων δεν μπορεί να αρθεί εδώ. Επιλύστε πρώτα τα ελλιπή στοιχεία του αριθμού αποστολής· οι εξαιρέσεις παραληπτών παραμένουν σε ισχύ.")}
          </p>}
          {n.hold&&!rowHoldActive&&<p data-sender-identity-history className="text-sm text-muted-foreground">{tr("Stored sender evidence (not a current hold):","ראיות מספר שמורות (לא עיכוב פעיל):","Αποθηκευμένα στοιχεία αποστολέα (όχι τρέχουσα αναμονή):")} <bdi>{formatCampaignDateTime(n.hold.observedAt,i18n.language)}</bdi></p>}
          {n.pause&&n.decision!=="allowed"&&<div className="flex flex-wrap gap-2">{(["keep","release"] as const).map(action=>
            <button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:n.instanceId,name:n.name,target:"pause",generation:n.pause!.generation,action})}>{action==="keep"?tr("Review keep pause","בדיקת השארת השהיה","Έλεγχος διατήρησης παύσης"):tr("Review release pause","בדיקת שחרור השהיה","Έλεγχος άρσης παύσης")}</button>)}</div>}
          {n.decision==="hold"&&!rowHoldActive&&!rowGlobalActive&&!n.pause&&<button type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:n.instanceId,name:n.name,target:"assessment",generation:"assessment",action:"keep"})}>{tr("Review keep evidence hold","בדיקת השארת עיכוב ראיות","Έλεγχος διατήρησης αναμονής στοιχείων")}</button>}
          {n.hold&&rowHoldActive&&n.decision!=="allowed"&&<div className="flex flex-wrap gap-2">{(["keep","release"] as const).map(action=>
            <button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:n.instanceId,name:n.name,target:"unattributed",generation:n.hold!.generation,action})}>{action==="keep"?tr("Review keep hold","בדיקת השארת עיכוב","Έλεγχος διατήρησης αναμονής"):tr("Review release hold","בדיקת שחרור עיכוב","Έλεγχος άρσης αναμονής")}</button>)}</div>}
        </article>;
      })}</div>}
      {overview&&!overview.numbers.some(n=>n.decision!=="allowed")&&!globalActive&&<p>{tr("No number holds.","אין השהיות מספרים.","Δεν υπάρχουν παύσεις αριθμών.")}</p>}
      <h4 className="font-semibold">{tr("Held follow-ups","הודעות המשך מושהות","Συνέχειες σε αναμονή")}</h4><p className="text-sm">{tr("Only saved recipients are listed; dynamic audiences may add more.","מוצגים נמענים שמורים בלבד; קהל דינמי עשוי להוסיף נוספים.","Εμφανίζονται μόνο αποθηκευμένοι παραλήπτες· δυναμικά κοινά μπορεί να προσθέσουν άλλους.")}</p>
      {followups.data?.map(item=><article key={item.campaignId+item.phone} className="space-y-2 rounded border p-3"><p className="flex min-w-0 flex-wrap gap-x-2 gap-y-1"><bdi dir="auto" className="break-words">{item.campaignName}</bdi><bdi dir="ltr" className="whitespace-nowrap">{item.phone}</bdi></p><p>{label(item.reason)}</p><div className="flex flex-wrap gap-2">{(["keep","skip"] as const).map(action=><button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"followup",item,action})}>{action==="keep"?tr("Review keep","בדיקת השארה","Έλεγχος διατήρησης"):tr("Review skip","בדיקת דילוג","Έλεγχος παράλειψης")}</button>)}</div></article>)}
      {followups.data?.length===0&&<p>{tr("No held follow-ups.","אין הודעות המשך מושהות.","Δεν υπάρχουν συνέχειες σε αναμονή.")}</p>}
      {review&&<div role="group" aria-label={tr("Confirm safety review","אישור בדיקת בטיחות","Επιβεβαίωση ελέγχου ασφάλειας")} className="space-y-3 rounded border p-3"><p className="flex min-w-0 flex-wrap gap-x-2 gap-y-1"><bdi dir="auto" className="break-words">{review.kind==="sender"?review.name:review.item.campaignName}</bdi>{review.kind==="followup"&&<bdi dir="ltr" className="whitespace-nowrap">{review.item.phone}</bdi>}<span>{reviewLabel(review.action)}</span></p>
        {review.kind==="sender"&&review.target==="unattributed"&&review.action==="release"&&<label className="flex gap-2"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>{tr("I independently verified every observation in this hold was a false positive; no identity is being inferred.","אימתתי באופן עצמאי שכל האירועים בעיכוב זה הם זיהוי שגוי; לא משויכת זהות על סמך השערה.","Επαλήθευσα ανεξάρτητα ότι κάθε συμβάν ήταν ψευδώς θετικό· δεν συμπεραίνεται ταυτότητα.")}</label>}
        <label className="block">{tr("Operator","שם הבודק","Χειριστής")}<input className={field} maxLength={120} value={operator} onChange={e=>setOperator(e.target.value)}/></label><label className="block">{tr("Evidence and reason","ראיות וסיבת ההחלטה","Στοιχεία και αιτιολογία")}<textarea className={field} maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
        {holdReview&&<div className="space-y-2"><label className="block">{tr("Evidence reference","הפניה לראיות","Αναφορά στοιχείων")}<input className={field} maxLength={500} value={reference} onChange={e=>setReference(e.target.value)}/></label><label className="flex gap-2"><input type="checkbox" checked={referenceVerified} onChange={e=>setReferenceVerified(e.target.checked)}/>{tr("I independently checked this reference. Attaching it does not prove an identity or release the hold.","בדקתי הפניה זו באופן עצמאי. צירופה אינו מוכיח זהות ואינו משחרר את העיכוב.","Έλεγξα ανεξάρτητα αυτή την αναφορά. Η επισύναψη δεν αποδεικνύει ταυτότητα ούτε αίρει την αναμονή.")}</label>{legacyHold&&<button type="button" className="min-h-11 rounded border px-3" disabled={busy||!reference.trim()||!referenceVerified||!operator.trim()||evidence.trim().length<10} onClick={()=>attachEvidence()}>{tr("Attach evidence to legacy hold","צירוף ראיות לעיכוב ישן","Επισύναψη στοιχείων σε παλαιά αναμονή")}</button>}<p>{tr("Recorded observations: choose a matching archived message. Sender and recipient are accepted only when the stored evidence proves them.","אירועים שנרשמו: בחרו הודעה תואמת מהארכיון. השולח והנמען יתקבלו רק אם הראיות מוכיחות אותם.","Καταγεγραμμένα συμβάντα: επιλέξτε αντίστοιχο αρχειοθετημένο μήνυμα. Ο αποστολέας και ο παραλήπτης γίνονται δεκτοί μόνο εφόσον αποδεικνύονται.")}</p>{observations.isError&&<p role="alert">{tr("Could not load observations.","לא ניתן לטעון אירועים.","Δεν ήταν δυνατή η φόρτωση συμβάντων.")}</p>}{observations.data?.length===0&&<p>{tr("No recorded observations; older holds require independent review.","אין אירועים שמורים; עיכובים ישנים דורשים בדיקה עצמאית.","Δεν υπάρχουν καταγεγραμμένα συμβάντα· οι παλαιές αναμονές χρειάζονται ανεξάρτητο έλεγχο.")}</p>}{observations.data?.map(o=><div key={o.id} className="space-y-1 rounded border p-2"><p className="flex min-w-0 flex-wrap gap-x-2 gap-y-1"><bdi dir="ltr" className="max-w-full break-all">{o.messageId??tr("Message ID missing","מזהה הודעה חסר","Λείπει αναγνωριστικό μηνύματος")}</bdi><bdi dir="ltr" className="max-w-full break-all">{o.jid??o.jidAlt??"—"}</bdi><bdi className="whitespace-nowrap">{formatCampaignDateTime(o.observedAt,i18n.language)}</bdi></p><p className="break-words whitespace-pre-wrap">{o.messageText}</p><button type="button" className="min-h-11 rounded border px-3" disabled={busy||!reference.trim()||!referenceVerified||!operator.trim()||evidence.trim().length<10} onClick={()=>attachEvidence(o.id)}>{tr("Attach evidence to observation","צירוף ראיות לאירוע","Επισύναψη στοιχείων στο συμβάν")}</button> <button type="button" className="min-h-11 rounded border px-3" disabled={busy||!operator.trim()||evidence.trim().length<10} onClick={()=>attachEvidence(o.id,true)}>{tr("Keep this observation held","השארת האירוע בעיכוב","Διατήρηση αυτού του συμβάντος σε αναμονή")}</button>{o.candidates.length===0&&<p>{tr("No archived candidate; keep this hold.","אין מועמד בארכיון; השאירו את העיכוב.","Δεν υπάρχει υποψήφιο αρχείο· διατηρήστε την αναμονή.")}</p>}{o.candidates.map(c=><div key={c.id} className="space-y-2"><button type="button" disabled={busy||!operator.trim()||evidence.trim().length<10} className="min-h-11 rounded border px-3" onClick={()=>reconcile(o.id,c.id)}>{tr("Verify archived message","אימות הודעה מהארכיון","Επαλήθευση αρχειοθετημένου μηνύματος")} · {c.instanceName} · {c.id}</button> <button type="button" disabled={busy} className="min-h-11 rounded border px-3" onClick={()=>{setFalsePositive({observationId:o.id,archiveRecordId:c.id});setFalsePositiveVerified(false);}}>{tr("Review false positive","בדיקת זיהוי שגוי","Έλεγχος ψευδώς θετικού")}</button>{falsePositive?.observationId===o.id&&falsePositive.archiveRecordId===c.id&&<div className="space-y-2 rounded border p-2"><label className="flex gap-2"><input type="checkbox" checked={falsePositiveVerified} onChange={e=>setFalsePositiveVerified(e.target.checked)}/>{tr("I reviewed this message and its context independently and verified it is not an opt-out. This decision covers only this observation.","בדקתי באופן עצמאי את ההודעה וההקשר ואימתתי שאין זו בקשת הסרה. ההחלטה חלה רק על אירוע זה.","Εξέτασα ανεξάρτητα το μήνυμα και το πλαίσιο και επαλήθευσα ότι δεν είναι αίτημα εξαίρεσης. Η απόφαση αφορά μόνο αυτό το συμβάν.")}</label><button type="button" disabled={busy||!falsePositiveVerified||!operator.trim()||evidence.trim().length<10} className="min-h-11 rounded border px-3" onClick={()=>reconcile(o.id,c.id,true)}>{tr("Confirm false positive","אישור זיהוי שגוי","Επιβεβαίωση ψευδώς θετικού")}</button></div>}</div>)}</div>)}</div>}
        <div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded border px-3" onClick={()=>showAudit(review)}>{tr("View audit history","הצגת היסטוריית הבדיקה","Προβολή ιστορικού")}</button><button type="button" className="min-h-11 rounded border px-3" disabled={busy||!operator.trim()||evidence.trim().length<10||(review.kind==="sender"&&review.target==="unattributed"&&review.action==="release"&&!verified)} onClick={submit}>{tr("Confirm action","אישור הפעולה","Επιβεβαίωση ενέργειας")}</button><button type="button" className="min-h-11 rounded border px-3" disabled={busy} onClick={()=>select(null)}>{tr("Cancel","ביטול","Ακύρωση")}</button></div>
        {audit&&<ul className="space-y-2">{audit.map((entry,i)=><li key={i} className="break-words text-sm"><time dateTime={entry.recordedAt}>{formatCampaignDateTime(entry.recordedAt,i18n.language)}</time> · {entry.operator} · {reviewLabel(entry.action)} {entry.outcome?reviewLabel(entry.outcome):""} · {entry.evidence}</li>)}</ul>}
      </div>}
      {notice&&<p role="status">{notice}</p>}
    </div>}
  </section>;
}

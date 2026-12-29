import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiGlobal } from "@/lib/queries/api";

type Stamp={generation:string;observedAt:string};
type Pause={generation:string;pausedAt:string;threshold:number;numerator:number;denominator:number};
type NumberState={instanceId:string;name:string;decision:"allowed"|"hold"|"paused";reason:string;pause?:Pause;hold?:Stamp;globalHold?:Stamp};
type Overview={globalHold?:Stamp;numbers:NumberState[]};
type FollowUp={campaignId:string;campaignName:string;parentCampaignId:string;phone:string;reason:"replied"|"unavailable"};
type Review={kind:"sender";instanceId:string;name:string;target:"pause"|"unattributed"|"assessment";generation:string;action:"keep"|"release"}|{kind:"followup";item:FollowUp;action:"keep"|"skip"};
type Audit={action:string;operator:string;evidence:string;recordedAt:string;target?:string;outcome?:string};
const field="min-w-0 w-full rounded border bg-background p-2";

export function OperatorProtection(){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.toLowerCase().startsWith("he")?he:i18n.language.toLowerCase().startsWith("el")?el:en;
  const [open,setOpen]=useState(false); const [review,setReview]=useState<Review|null>(null); const [operator,setOperator]=useState(""); const [evidence,setEvidence]=useState(""); const [verified,setVerified]=useState(false); const [busy,setBusy]=useState(false); const [notice,setNotice]=useState("");
  const [audit,setAudit]=useState<Audit[]|null>(null);
  const numbers=useQuery({queryKey:["campaign-sender-protection"],enabled:open,retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/operator/sender-protection");return data as Overview;}});
  const followups=useQuery({queryKey:["campaign-follow-up-review"],enabled:open,retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/operator/follow-ups");return data as FollowUp[];}});
  const label=(reason:string)=>({
    threshold_crossed:tr("Opt-out threshold crossed","סף ההסרה נחצה","Υπέρβαση ορίου εξαιρέσεων"),
    unattributed_opt_out:tr("Unattributed opt-out","הסרה ללא שיוך","Εξαίρεση χωρίς ταυτοποίηση"),
    unmatched_suppression:tr("Suppression without sender evidence","הסרה ללא ראיות למספר","Εξαίρεση χωρίς στοιχεία αποστολέα"),
    uncertain_delivery:tr("Delivery is uncertain","תוצאת השליחה אינה ידועה","Αβέβαιη παράδοση"),
    insufficient_evidence:tr("Insufficient receipt or identity evidence","חסרות ראיות מסירה או זהות","Ανεπαρκή στοιχεία παράδοσης ή ταυτότητας"),
    number_threshold_missing:tr("Number threshold is missing","חסר סף למספר","Λείπει όριο αριθμού"),
    missing_opt_out_history:tr("Opt-out history is missing","חסר היסטוריית הסרות","Λείπει ιστορικό εξαιρέσεων"),
    below_threshold:tr("Below threshold","מתחת לסף","Κάτω από το όριο"),
    no_opt_outs:tr("No recorded opt-outs","לא נרשמו הסרות","Δεν καταγράφηκαν εξαιρέσεις"),
    replied:tr("Recipient replied","הנמען השיב","Ο παραλήπτης απάντησε"),
    unavailable:tr("Reply evidence unavailable","ראיות התשובה אינן זמינות","Μη διαθέσιμα στοιχεία απάντησης"),
  } as Record<string,string>)[reason]??reason;
  function select(value:Review){setReview(value);setOperator("");setEvidence("");setVerified(false);setNotice("");setAudit(null);}
  async function showAudit(value:Review){setNotice("");try{const {data}=value.kind==="sender"?await apiGlobal.get("/campaigns/operator/sender-protection/audit",{params:{instanceId:value.instanceId}}):await apiGlobal.get("/campaigns/operator/follow-ups/audit",{params:{campaignId:value.item.campaignId,phone:value.item.phone}});setAudit(data);}catch{setNotice(tr("Could not load the audit history.","לא ניתן לטעון את היסטוריית הבדיקה.","Δεν ήταν δυνατή η φόρτωση ιστορικού."));}}
  async function submit(){if(!review||busy||!operator.trim()||evidence.trim().length<10)return;if(review.kind==="sender"&&review.target==="unattributed"&&review.action==="release"&&!verified)return;
    setBusy(true);setNotice("");try{
      const payload=review.kind==="sender"?{instanceId:review.instanceId,target:review.target,action:review.action,generation:review.generation,operator:operator.trim(),evidence:evidence.trim(),...(review.target==="unattributed"&&review.action==="release"?{verifiedFalsePositive:verified}:{})}:{campaignId:review.item.campaignId,phone:review.item.phone,action:review.action,operator:operator.trim(),evidence:evidence.trim()};
      const {data}=await apiGlobal.post(review.kind==="sender"?"/campaigns/operator/sender-protection/resolve":"/campaigns/operator/follow-ups/resolve",payload);
      setNotice(tr("Recorded:","נרשם:","Καταγράφηκε:")+" "+String(data.outcome));setReview(null);await Promise.all([numbers.refetch(),followups.refetch()]);
    }catch(error){const response=(error as {response?:{data?:{outcome?:string;reason?:string}}})?.response?.data;setNotice(tr("Action not applied:","הפעולה לא בוצעה:","Η ενέργεια δεν εφαρμόστηκε:")+" "+label(response?.reason??response?.outcome??"unavailable"));await Promise.all([numbers.refetch(),followups.refetch()]);}finally{setBusy(false);}}
  return <section aria-label={tr("Safety review","בדיקת בטיחות","Έλεγχος ασφάλειας")} className="space-y-3 rounded border p-3">
    <button type="button" className="min-h-11 font-semibold" aria-expanded={open} onClick={()=>setOpen(!open)}>{tr("Review number holds and follow-ups","בדיקת השהיות מספרים והודעות המשך","Έλεγχος παύσεων αριθμών και συνεχειών")}</button>
    {open&&<div className="space-y-4">
      <p className="text-sm">{tr("Review independent evidence before making a change. Releasing a pause is blocked while any applicable threshold still applies. A skipped follow-up will not be sent.","בדקו ראיות עצמאיות לפני שינוי. שחרור השהיה נחסם כל עוד סף כלשהו עדיין חל. הודעת המשך שסומנה לדילוג לא תישלח.","Ελέγξτε ανεξάρτητα στοιχεία πριν από αλλαγή. Η άρση παύσης εμποδίζεται όσο ισχύει όριο. Μια συνέχεια που παραλείπεται δεν θα σταλεί.")}</p>
      {(numbers.isLoading||followups.isLoading)&&<p role="status">{tr("Loading…","טוען…","Φόρτωση…")}</p>}
      {(numbers.isError||followups.isError)&&<p role="alert">{tr("Safety review could not be loaded.","לא ניתן לטעון את בדיקת הבטיחות.","Δεν ήταν δυνατή η φόρτωση του ελέγχου.")}</p>}
      {numbers.data?.globalHold&&<article className="space-y-2 rounded border p-3"><h4 className="font-semibold">{tr("Unattributed sender: all numbers held","שולח לא מזוהה: כל המספרים מושהים","Μη ταυτοποιημένος αποστολέας: όλοι οι αριθμοί σε αναμονή")}</h4><p>{new Date(numbers.data.globalHold.observedAt).toLocaleString(i18n.language)}</p><div className="flex flex-wrap gap-2">{(["keep","release"] as const).map(action=><button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:"",name:tr("All numbers","כל המספרים","Όλοι οι αριθμοί"),target:"unattributed",generation:numbers.data!.globalHold!.generation,action})}>{action==="keep"?tr("Review keep","בדיקת השארה","Έλεγχος διατήρησης"):tr("Review release","בדיקת שחרור","Έλεγχος άρσης")}</button>)}</div></article>}
      <h4 className="font-semibold">{tr("Numbers","מספרים","Αριθμοί")}</h4>
      {numbers.data?.numbers.filter(n=>n.decision!=="allowed").map(n=><article key={n.instanceId} className="space-y-2 rounded border p-3"><p className="break-words font-medium">{n.name}</p><p>{label(n.reason)}{n.pause&&<> · {n.pause.numerator}/{n.pause.denominator} · {n.pause.threshold}%</>}</p>{n.pause&&<div className="flex flex-wrap gap-2">{(["keep","release"] as const).map(action=><button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:n.instanceId,name:n.name,target:"pause",generation:n.pause!.generation,action})}>{action==="keep"?tr("Review keep pause","בדיקת השארת השהיה","Έλεγχος διατήρησης παύσης"):tr("Review release pause","בדיקת שחרור השהיה","Έλεγχος άρσης παύσης")}</button>)}</div>}{n.decision==="hold"&&!n.hold&&!n.globalHold&&<button type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:n.instanceId,name:n.name,target:"assessment",generation:"assessment",action:"keep"})}>{tr("Review keep evidence hold","בדיקת השארת עיכוב ראיות","Έλεγχος διατήρησης αναμονής στοιχείων")}</button>}{n.hold&&<div className="flex flex-wrap gap-2">{(["keep","release"] as const).map(action=><button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"sender",instanceId:n.instanceId,name:n.name,target:"unattributed",generation:n.hold!.generation,action})}>{action==="keep"?tr("Review keep hold","בדיקת השארת עיכוב","Έλεγχος διατήρησης αναμονής"):tr("Review release hold","בדיקת שחרור עיכוב","Έλεγχος άρσης αναμονής")}</button>)}</div>}</article>)}
      {numbers.data&&!numbers.data.numbers.some(n=>n.decision!=="allowed")&&!numbers.data.globalHold&&<p>{tr("No number holds.","אין השהיות מספרים.","Δεν υπάρχουν παύσεις αριθμών.")}</p>}
      <h4 className="font-semibold">{tr("Held follow-ups","הודעות המשך מושהות","Συνέχειες σε αναμονή")}</h4><p className="text-sm">{tr("Only saved recipients are listed; dynamic audiences may add more.","מוצגים נמענים שמורים בלבד; קהל דינמי עשוי להוסיף נוספים.","Εμφανίζονται μόνο αποθηκευμένοι παραλήπτες· δυναμικά κοινά μπορεί να προσθέσουν άλλους.")}</p>
      {followups.data?.map(item=><article key={item.campaignId+item.phone} className="space-y-2 rounded border p-3"><p className="break-all">{item.campaignName} · <bdi>{item.phone}</bdi></p><p>{label(item.reason)}</p><div className="flex flex-wrap gap-2">{(["keep","skip"] as const).map(action=><button key={action} type="button" className="min-h-11 rounded border px-3" onClick={()=>select({kind:"followup",item,action})}>{action==="keep"?tr("Review keep","בדיקת השארה","Έλεγχος διατήρησης"):tr("Review skip","בדיקת דילוג","Έλεγχος παράλειψης")}</button>)}</div></article>)}
      {followups.data?.length===0&&<p>{tr("No held follow-ups.","אין הודעות המשך מושהות.","Δεν υπάρχουν συνέχειες σε αναμονή.")}</p>}
      {review&&<div role="group" aria-label={tr("Confirm safety review","אישור בדיקת בטיחות","Επιβεβαίωση ελέγχου ασφάλειας")} className="space-y-3 rounded border p-3"><p className="break-words">{review.kind==="sender"?review.name:review.item.campaignName+" · "+review.item.phone} · {review.action}</p>
        {review.kind==="sender"&&review.target==="unattributed"&&review.action==="release"&&<label className="flex gap-2"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>{tr("I independently verified every observation in this hold was a false positive; no identity is being inferred.","אימתתי באופן עצמאי שכל האירועים בעיכוב זה הם זיהוי שגוי; לא משויכת זהות על סמך השערה.","Επαλήθευσα ανεξάρτητα ότι κάθε συμβάν ήταν ψευδώς θετικό· δεν συμπεραίνεται ταυτότητα.")}</label>}
        <label className="block">{tr("Operator","שם הבודק","Χειριστής")}<input className={field} maxLength={120} value={operator} onChange={e=>setOperator(e.target.value)}/></label><label className="block">{tr("Evidence and reason","ראיות וסיבת ההחלטה","Στοιχεία και αιτιολογία")}<textarea className={field} maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
        <div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded border px-3" onClick={()=>showAudit(review)}>{tr("View audit history","הצגת היסטוריית הבדיקה","Προβολή ιστορικού")}</button><button type="button" className="min-h-11 rounded border px-3" disabled={busy||!operator.trim()||evidence.trim().length<10||(review.kind==="sender"&&review.target==="unattributed"&&review.action==="release"&&!verified)} onClick={submit}>{tr("Confirm action","אישור הפעולה","Επιβεβαίωση ενέργειας")}</button><button type="button" className="min-h-11 rounded border px-3" disabled={busy} onClick={()=>setReview(null)}>{tr("Cancel","ביטול","Ακύρωση")}</button></div>
        {audit&&<ul className="space-y-2">{audit.map((entry,i)=><li key={i} className="break-words text-sm">{new Date(entry.recordedAt).toLocaleString(i18n.language)} · {entry.operator} · {entry.action} {entry.outcome??""} · {entry.evidence}</li>)}</ul>}
      </div>}
      {notice&&<p role="status">{notice}</p>}
    </div>}
  </section>;
}

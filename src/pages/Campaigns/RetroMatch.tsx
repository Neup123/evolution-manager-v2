import { useTranslation } from "react-i18next";
import { formatCampaignDateTime } from "./campaign-date";
import { useState } from "react";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";

type Candidate={phone:string;instanceId:string;messageId:string;language:string;sentAt:string;similarity:number};
const key=(row:Candidate)=>JSON.stringify([row.phone,row.instanceId,row.messageId]);
function isCandidate(row:unknown):row is Candidate {
  if(!row||typeof row!=="object")return false;
  const r=row as Record<string,unknown>;
  return typeof r.phone==="string"&&typeof r.instanceId==="string"&&typeof r.messageId==="string"&&typeof r.language==="string"&&typeof r.sentAt==="string"&&typeof r.similarity==="number"&&Number.isFinite(r.similarity);
}
export function RetroMatch({campaigns,onApproved}:{campaigns:{id:string;name:string}[];onApproved:()=>void}){
  const { i18n } = useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.toLowerCase().startsWith("he")?he:i18n.language.toLowerCase().startsWith("el")?el:en;
  const [chosen,setChosen]=useState("");
  const id=campaigns.some(c=>c.id===chosen)?chosen:campaigns[0]?.id??"";
  const [days,setDays]=useState("7");
  const [threshold,setThreshold]=useState("90");
  const [candidates,setCandidates]=useState<Candidate[]|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<number|null>(null);
  const valid=days!==""&&Number.isInteger(Number(days))&&Number(days)>=1&&Number(days)<=30&&threshold!==""&&Number.isFinite(Number(threshold))&&Number(threshold)>=0&&Number(threshold)<=100;
  function clear(){setCandidates(null);setSelected([]);setError("");setResult(null);}
  async function preview(){
    if(!id||!valid||busy)return;
    clear();setBusy(true);
    try{
      const {data}=await apiGlobal.post("/campaigns/"+encodeURIComponent(id)+"/retro-match/preview",{days:Number(days),threshold:Number(threshold)});
      if(!Array.isArray(data?.candidates)||!data.candidates.every(isCandidate))throw new Error("Invalid preview");
      setCandidates(data.candidates);
    }catch{setError(tr("Could not load retro-match preview. The server may not support it.","לא ניתן לטעון התאמות. ייתכן שהשרת אינו תומך בכך.","Δεν ήταν δυνατή η φόρτωση αντιστοιχιών. Ο διακομιστής ίσως δεν το υποστηρίζει."));}finally{setBusy(false);}
  }
  async function approve(){
    if(!id||!candidates||!selected.length||busy)return;
    const approved=candidates.filter(row=>selected.includes(key(row))).map(({phone,instanceId,messageId})=>({phone,instanceId,messageId}));
    setBusy(true);setError("");
    try{
      const {data}=await apiGlobal.post("/campaigns/"+encodeURIComponent(id)+"/retro-match/approve",{days:Number(days),threshold:Number(threshold),approved});
      if(!Number.isSafeInteger(data?.added)||data.added<0)throw new Error("Invalid approval response");
      setCandidates(null);setSelected([]);setResult(data.added);onApproved();
    }catch{setCandidates(null);setSelected([]);setError(tr("Approval could not be confirmed. Refresh the board and preview again before retrying.","לא ניתן לאשר את הפעולה. רעננו את הלוח ואת התצוגה לפני ניסיון חוזר.","Η έγκριση δεν επιβεβαιώθηκε. Ανανεώστε τον πίνακα και την προεπισκόπηση πριν δοκιμάσετε ξανά."));}finally{setBusy(false);}
  }
  return <section aria-label={tr("Retro-match messages","התאמת הודעות קודמות","Αντιστοίχιση προηγούμενων μηνυμάτων")} className="min-w-0 space-y-4">
    <h2 className="font-semibold">{tr("Find previously sent messages","איתור הודעות שנשלחו בעבר","Εύρεση μηνυμάτων που έχουν σταλεί")}</h2>
    <p className="text-sm text-muted-foreground">{tr("Preview similar outgoing messages, then select those to add as already sent. No message is sent. The server rechecks matches when you approve; results may change.","הציגו הודעות יוצאות דומות ובחרו אילו להוסיף כהודעות שנשלחו. לא תישלח הודעה. ההתאמות נבדקות שוב באישור ועשויות להשתנות.","Δείτε παρόμοια εξερχόμενα μηνύματα και επιλέξτε όσα θα προστεθούν ως ήδη σταλμένα. Δεν αποστέλλεται μήνυμα. Οι αντιστοιχίες επανελέγχονται κατά την έγκριση.")}</p>
    {!id?<p>{tr("No saved campaign available.","אין קמפיין שמור זמין.","Δεν υπάρχει αποθηκευμένη καμπάνια.")}</p>:<>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">{tr("Campaign to match","קמפיין להתאמה","Καμπάνια για αντιστοίχιση")}<select aria-label={tr("Campaign to match","קמפיין להתאמה","Καμπάνια για αντιστοίχιση")} className="min-h-11 min-w-0 rounded border bg-background p-2" value={id} disabled={busy} onChange={e=>{setChosen(e.target.value);clear();}}>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">{tr("Lookback days","ימי חיפוש לאחור","Ημέρες αναζήτησης")}<input className="min-h-11 min-w-0 rounded border bg-background p-2" type="number" min="1" max="30" step="1" value={days} disabled={busy} onChange={e=>{setDays(e.target.value);clear();}}/></label>
        <label className="grid gap-1 text-sm">{tr("Minimum similarity (%)","דמיון מינימלי (%)","Ελάχιστη ομοιότητα (%)")}<input className="min-h-11 min-w-0 rounded border bg-background p-2" type="number" min="0" max="100" step="any" value={threshold} disabled={busy} onChange={e=>{setThreshold(e.target.value);clear();}}/></label>
        <Button className="min-h-11 max-w-full whitespace-normal" type="button" disabled={busy||!valid} onClick={preview}>{tr("Preview matches","תצוגת התאמות","Προεπισκόπηση αντιστοιχιών")}</Button>
      </div>
      {!valid&&<p role="alert">{tr("Enter 1–30 whole days and a similarity from 0 to 100.","יש להזין 1–30 ימים שלמים ודמיון בין 0 ל־100.","Εισαγάγετε 1–30 ακέραιες ημέρες και ομοιότητα από 0 έως 100.")}</p>}
      {busy&&<p role="status">{tr("Working…","מעבד…","Επεξεργασία…")}</p>}{error&&<p role="alert">{error}</p>}{result!==null&&<p role="status">{result} {tr("matches added as already sent. Refresh the preview to review remaining matches.","התאמות נוספו כהודעות שנשלחו. רעננו את התצוגה לבדיקת יתר ההתאמות.","αντιστοιχίες προστέθηκαν ως ήδη σταλμένες. Ανανεώστε την προεπισκόπηση για τις υπόλοιπες.")}</p>}
      {candidates&&<div className="space-y-3"><p>{candidates.length} {tr("candidates. Message text is not included in this preview; check the message ID and conversation before approving.","מועמדים. טקסט ההודעות אינו מוצג; בדקו את מזהה ההודעה והשיחה לפני האישור.","υποψήφια μηνύματα. Το κείμενο δεν εμφανίζεται· ελέγξτε το αναγνωριστικό και τη συνομιλία πριν την έγκριση.")}</p>
        {!candidates.length?<p>{tr("No matches found.","לא נמצאו התאמות.","Δεν βρέθηκαν αντιστοιχίες.")}</p>:<><p className="text-xs text-muted-foreground">{tr("Scroll the table sideways to see every column.","גללו את הטבלה לצדדים כדי לראות את כל העמודות.","Σύρετε τον πίνακα οριζόντια για όλες τις στήλες.")}</p><div role="region" tabIndex={0} aria-label={tr("Sent message matches table","טבלת התאמות הודעות שנשלחו","Πίνακας αντιστοίχισης απεσταλμένων")} className="max-w-full min-w-0 overflow-x-auto"><table className="min-w-[42rem] w-full text-start text-sm [&_th]:px-2 [&_th]:py-2 [&_td]:px-2 [&_td]:py-2"><thead><tr><th scope="col">{tr("Select","בחירה","Επιλογή")}</th><th scope="col">{tr("Recipient","נמען","Παραλήπτης")}</th><th scope="col">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col">{tr("Language","שפה","Γλώσσα")}</th><th scope="col">{tr("Sent at","זמן שליחה","Ώρα αποστολής")}</th><th scope="col">{tr("Similarity","דמיון","Ομοιότητα")}</th><th scope="col">{tr("Message ID","מזהה הודעה","Αναγνωριστικό μηνύματος")}</th></tr></thead><tbody>{candidates.map(row=><tr key={key(row)} className="border-t"><td><label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center"><input type="checkbox" aria-label={tr("Select ","בחירת ","Επιλογή ")+row.phone+" "+row.messageId} checked={selected.includes(key(row))} disabled={busy} onChange={e=>setSelected(old=>e.target.checked?[...old,key(row)]:old.filter(k=>k!==key(row)))}/></label></td><td><bdi dir="ltr">{row.phone}</bdi></td><td>{row.instanceId}</td><td>{row.language}</td><td><time dateTime={row.sentAt}><bdi>{formatCampaignDateTime(row.sentAt,i18n.language)}</bdi></time></td><td>{row.similarity}%</td><td><bdi dir="ltr">{row.messageId}</bdi></td></tr>)}</tbody></table></div><Button className="min-h-11 max-w-full whitespace-normal" type="button" disabled={busy||!selected.length} onClick={approve}>{tr("Add selected as already sent","הוספת הנבחרים כהודעות שנשלחו","Προσθήκη επιλεγμένων ως ήδη σταλμένων")} ({selected.length})</Button></>}
      </div>}
    </>}
  </section>;
}

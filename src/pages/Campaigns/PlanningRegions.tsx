import { useTranslation } from "react-i18next";
type Breakdown={language:string;region:string|null;recipients:number};
type NumberBreakdown={instanceId:string;plannedRecipients:number;breakdown:Breakdown[]};
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
function validBreakdown(value:unknown):value is Breakdown {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return typeof row.language==="string"&&!!row.language&&(row.region===null||(typeof row.region==="string"&&!!row.region))&&count(row.recipients);
}
function validNumber(value:unknown):value is NumberBreakdown {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  if(typeof row.instanceId!=="string"||!row.instanceId||!count(row.plannedRecipients)||!Array.isArray(row.breakdown)||!row.breakdown.every(validBreakdown))return false;
  return row.breakdown.reduce((sum,item)=>sum+item.recipients,0)===row.plannedRecipients&&new Set(row.breakdown.map(item=>JSON.stringify([item.language,item.region]))).size===row.breakdown.length;
}
export function PlanningRegions({numbers}:{numbers:unknown}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.split("-")[0]==="he"?he:i18n.language.split("-")[0]==="el"?el:en;
  const valid=Array.isArray(numbers)&&numbers.every(validNumber)&&new Set(numbers.map(row=>row.instanceId)).size===numbers.length;
  return <section aria-label={tr("Assignments by language and region","שיוכים לפי שפה ואזור","Αναθέσεις ανά γλώσσα και περιοχή")} className="space-y-2 rounded-lg border p-3">
    <h3 className="font-semibold">{tr("Assignments by language and region","שיוכים לפי שפה ואזור","Αναθέσεις ανά γλώσσα και περιοχή")}</h3>
    {!valid?<p role="status" className="text-sm text-muted-foreground">{tr("Language and region breakdown is unavailable from this server.","פירוט לפי שפה ואזור אינו זמין מהשרת.","Η ανάλυση ανά γλώσσα και περιοχή δεν είναι διαθέσιμη από τον διακομιστή.")}</p>:numbers.every(row=>row.breakdown.length===0)?<p className="text-sm">{tr("No assigned recipients in this breakdown.","אין נמענים משויכים בפירוט זה.","Δεν υπάρχουν ανατεθειμένοι παραλήπτες σε αυτή την ανάλυση.")}</p>:<>
      <p className="text-sm text-muted-foreground">{tr("Snapshot only; assignments can change before sending.","תמונת מצב בלבד; השיוכים עשויים להשתנות לפני השליחה.","Μόνο στιγμιότυπο· οι αναθέσεις μπορεί να αλλάξουν πριν από την αποστολή.")}</p>
      <div role="region" tabIndex={0} aria-label={tr("Language and region table","טבלת שפה ואזור","Πίνακας γλώσσας και περιοχής")} className="min-w-0 max-w-full overflow-x-auto"><table className="w-full min-w-[30rem] text-start text-sm [&_td]:px-2 [&_th]:px-2 [&_td]:py-2 [&_th]:py-2"><thead><tr><th scope="col">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col">{tr("Language","שפה","Γλώσσα")}</th><th scope="col">{tr("Region","אזור","Περιοχή")}</th><th scope="col">{tr("Recipients","נמענים","Παραλήπτες")}</th></tr></thead><tbody>
        {numbers.flatMap(row=>row.breakdown.map(item=><tr key={JSON.stringify([row.instanceId,item.language,item.region])} className="border-t"><td><bdi>{row.instanceId}</bdi></td><td><bdi>{item.language}</bdi></td><td>{item.region===null?tr("Not reported","לא דווח","Δεν αναφέρθηκε"):<bdi>{item.region}</bdi>}</td><td>{item.recipients}</td></tr>))}
      </tbody></table></div>
    </>}
  </section>;
}

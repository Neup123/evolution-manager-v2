import { useTranslation } from "react-i18next";
type NumberPlan={instanceId:string;privateDailyCap:number|null;campaignDailyCap:number;effectiveCap:number;coldOpeningsUsed:number;remaining:number;projectedColdOpenings:number;projectedRemaining:number};
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
function validPlan(value:unknown):value is NumberPlan {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return typeof row.instanceId==="string"&&!!row.instanceId&&
    (row.privateDailyCap===null||count(row.privateDailyCap))&&
    count(row.campaignDailyCap)&&count(row.effectiveCap)&&count(row.coldOpeningsUsed)&&count(row.remaining)&&count(row.projectedColdOpenings)&&count(row.projectedRemaining);
}
export function PlanningQuotas({numbers}:{numbers:unknown}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.split("-")[0]==="he"?he:i18n.language.split("-")[0]==="el"?el:en;
  const valid=Array.isArray(numbers)&&numbers.every(validPlan)&&new Set(numbers.map(row=>row.instanceId)).size===numbers.length;
  return <section aria-label="Sending number capacity" className="space-y-2 rounded-lg border p-3">
    <h3 className="font-semibold">{tr("Sending number capacity","קיבולת מספרים שולחים","Χωρητικότητα αριθμών αποστολής")}</h3>
    {!valid?<p role="status" className="text-sm text-muted-foreground">{tr("Capacity details are unavailable from this server.","פרטי הקיבולת אינם זמינים מהשרת.","Τα στοιχεία χωρητικότητας δεν είναι διαθέσιμα από τον διακομιστή.")}</p>:numbers.length===0?<p className="text-sm">{tr("No sending numbers in this snapshot.","אין מספרים שולחים בתמונת מצב זו.","Δεν υπάρχουν αριθμοί αποστολής σε αυτό το στιγμιότυπο.")}</p>:<>
      <p className="text-sm text-muted-foreground">{tr("Used counts distinct new or dormant recipients across all sends in a rolling 24 hours, not messages sent today by this campaign. The campaign cap applies per number. Projections do not reserve capacity.","הניצול סופר נמענים חדשים או לא פעילים בכל השליחות בחלון מתגלגל של 24 שעות, לא הודעות מהקמפיין היום. מכסת הקמפיין חלה על כל מספר בנפרד.","Η χρήση μετρά διαφορετικούς νέους ή ανενεργούς παραλήπτες σε κυλιόμενο 24ωρο, όχι μηνύματα της καμπάνιας σήμερα. Το όριο καμπάνιας ισχύει ανά αριθμό.")}</p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Capacity table"><table className="w-full min-w-[60rem] text-start text-sm"><thead><tr><th scope="col" className="whitespace-nowrap px-3 py-2 text-start">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Private cap","מכסה פרטית","Ιδιωτικό όριο")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Campaign cap per number","מכסת קמפיין למספר","Όριο καμπάνιας ανά αριθμό")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Effective cap","מכסה בפועל","Ισχύον όριο")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Used, rolling 24h","ניצול ב־24 שעות מתגלגלות","Χρήση κυλιόμενου 24ώρου")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Remaining now","נותרו כעת","Υπόλοιπο τώρα")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Planned openings","פניות מתוכננות","Προγραμματισμένες επαφές")}</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">{tr("Projected remaining","יתרה צפויה","Προβλεπόμενο υπόλοιπο")}</th></tr></thead><tbody>
        {numbers.map(row=><tr key={row.instanceId} className="border-t"><td className="px-3 py-2 text-start"><bdi>{row.instanceId}</bdi></td><td className="px-3 py-2 text-end tabular-nums">{row.privateDailyCap===null?tr("Not set","לא הוגדר","Δεν έχει οριστεί"):row.privateDailyCap}</td><td className="px-3 py-2 text-end tabular-nums">{row.campaignDailyCap}</td><td className="px-3 py-2 text-end tabular-nums">{row.effectiveCap}</td><td className="px-3 py-2 text-end tabular-nums">{row.coldOpeningsUsed}</td><td className="px-3 py-2 text-end tabular-nums">{row.remaining}</td><td className="px-3 py-2 text-end tabular-nums">{row.projectedColdOpenings}</td><td className="px-3 py-2 text-end tabular-nums">{row.projectedRemaining}</td></tr>)}
      </tbody></table></div>
    </>}
  </section>;
}

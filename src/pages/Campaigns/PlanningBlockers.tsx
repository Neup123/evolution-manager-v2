import { useTranslation } from "react-i18next";
import { planningReason } from "./planning-labels";
type Blocker={tier:"global"|"campaign"|"number"|"availability";reason:string;instanceId?:string;dimension?:"region"|"language"};
function isBlocker(value:unknown):value is Blocker {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return (row.tier==="global"||row.tier==="campaign"||row.tier==="number"||row.tier==="availability")&&typeof row.reason==="string"&&!!row.reason&&
    (row.instanceId===undefined||(typeof row.instanceId==="string"&&!!row.instanceId))&&
    (row.dimension===undefined||row.dimension==="region"||row.dimension==="language");
}
export function PlanningBlockers({blockers}:{blockers:unknown}){
  const {i18n}=useTranslation();
  const language=i18n.language.toLowerCase().split("-")[0];
  const tr=(en:string,he:string,el:string)=>language==="he"?he:language==="el"?el:en;
  if(!Array.isArray(blockers)||!blockers.every(isBlocker))return <span>{tr("Blocker details unavailable","פרטי החסמים אינם זמינים","Οι λεπτομέρειες εμποδίων δεν είναι διαθέσιμες")}</span>;
  if(!blockers.length)return <span>{tr("No blocker detail reported","לא דווח פירוט חסמים","Δεν αναφέρθηκαν λεπτομέρειες εμποδίων")}</span>;
  return <ul className="space-y-1">{blockers.map((blocker,index)=><li key={JSON.stringify([blocker.tier,blocker.reason,blocker.instanceId,blocker.dimension,index])}>
    <span>{blocker.tier==="global"?tr("Global","כללי","Γενικό"):blocker.tier==="campaign"?tr("Campaign","קמפיין","Καμπάνια"):blocker.tier==="number"?tr("Number","מספר","Αριθμός"):tr("Availability","זמינות","Διαθεσιμότητα")}: {planningReason(blocker.reason,i18n.language)}</span>{blocker.dimension&&<span> ({blocker.dimension==="region"?tr("region","אזור","περιοχή"):tr("language","שפה","γλώσσα")})</span>}{blocker.instanceId&&<> · <bdi>{blocker.instanceId}</bdi></>}
  </li>)}</ul>;
}

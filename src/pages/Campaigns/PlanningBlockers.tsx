import { useTranslation } from "react-i18next";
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
  const disabled=language==="he"?"הגנת האוטומציה או מעקב הפניות כבויים במספר השולח":language==="el"?"Η προστασία αυτοματισμού ή η παρακολούθηση νέων επαφών είναι ανενεργή στον αριθμό αποστολής":"Outbound safety or outreach tracking is disabled for this number";
  if(!Array.isArray(blockers)||!blockers.every(isBlocker))return <span>Blocker details unavailable</span>;
  if(!blockers.length)return <span>No blocker detail reported</span>;
  return <ul className="space-y-1">{blockers.map((blocker,index)=><li key={JSON.stringify([blocker.tier,blocker.reason,blocker.instanceId,blocker.dimension,index])}>
    <span>{blocker.reason==="safety_tracking_disabled"?disabled:`${blocker.tier}: ${blocker.reason}`}</span>{blocker.dimension&&<span> ({blocker.dimension})</span>}{blocker.instanceId&&<> · <bdi>{blocker.instanceId}</bdi></>}
  </li>)}</ul>;
}

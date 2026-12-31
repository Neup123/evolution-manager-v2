import { useTranslation } from "react-i18next";
import { outreachLabel } from "./planning-labels";
type CapBlock={instanceId:string;category:string;tiers:("number"|"campaign")[]};
function isCapBlock(value:unknown):value is CapBlock {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return typeof row.instanceId==="string"&&!!row.instanceId&&typeof row.category==="string"&&!!row.category&&Array.isArray(row.tiers)&&row.tiers.every(tier=>tier==="number"||tier==="campaign");
}
export function PlanningCapBlocks({blocks}:{blocks:unknown}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.split("-")[0]==="he"?he:i18n.language.split("-")[0]==="el"?el:en;
  if(!Array.isArray(blocks)||!blocks.every(isCapBlock))return <span>{tr("Cap details unavailable","פרטי המכסה אינם זמינים","Οι λεπτομέρειες ορίου δεν είναι διαθέσιμες")}</span>;
  if(!blocks.length)return <span>{tr("No cap detail reported","לא דווח פירוט מכסה","Δεν αναφέρθηκαν λεπτομέρειες ορίου")}</span>;
  return <ul className="space-y-1">{blocks.map((block,index)=><li key={JSON.stringify([block.instanceId,index])}>
    <bdi>{block.instanceId}</bdi>: {block.tiers.length?block.tiers.map(tier=>tier==="number"?tr("Number cap","מכסת מספר","Όριο αριθμού"):tr("Campaign cap","מכסת קמפיין","Όριο καμπάνιας")).join(", "):tr("No cap tier reported","לא דווחה רמת מכסה","Δεν αναφέρθηκε επίπεδο ορίου")} <span>({outreachLabel(block.category,i18n.language)})</span>
  </li>)}</ul>;
}

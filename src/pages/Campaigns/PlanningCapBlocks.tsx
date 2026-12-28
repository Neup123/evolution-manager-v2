type CapBlock={instanceId:string;category:string;tiers:("number"|"campaign")[]};
function isCapBlock(value:unknown):value is CapBlock {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return typeof row.instanceId==="string"&&!!row.instanceId&&typeof row.category==="string"&&!!row.category&&Array.isArray(row.tiers)&&row.tiers.every(tier=>tier==="number"||tier==="campaign");
}
export function PlanningCapBlocks({blocks}:{blocks:unknown}){
  if(!Array.isArray(blocks)||!blocks.every(isCapBlock))return <span>Cap details unavailable</span>;
  if(!blocks.length)return <span>No cap detail reported</span>;
  return <ul className="space-y-1">{blocks.map((block,index)=><li key={JSON.stringify([block.instanceId,index])}>
    <bdi>{block.instanceId}</bdi>: {block.tiers.length?block.tiers.map(tier=>tier==="number"?"Number cap":"Campaign cap").join(", "):"No cap tier reported"} <span>({block.category})</span>
  </li>)}</ul>;
}

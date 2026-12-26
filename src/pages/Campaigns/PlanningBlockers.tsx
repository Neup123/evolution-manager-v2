type Blocker={tier:"global"|"campaign"|"number"|"availability";reason:string;instanceId?:string;dimension?:"region"|"language"};
function isBlocker(value:unknown):value is Blocker {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return (row.tier==="global"||row.tier==="campaign"||row.tier==="number"||row.tier==="availability")&&typeof row.reason==="string"&&!!row.reason&&
    (row.instanceId===undefined||(typeof row.instanceId==="string"&&!!row.instanceId))&&
    (row.dimension===undefined||row.dimension==="region"||row.dimension==="language");
}
export function PlanningBlockers({blockers}:{blockers:unknown}){
  if(!Array.isArray(blockers)||!blockers.every(isBlocker))return <span>Blocker details unavailable</span>;
  if(!blockers.length)return <span>No blocker detail reported</span>;
  return <ul className="space-y-1">{blockers.map((blocker,index)=><li key={JSON.stringify([blocker.tier,blocker.reason,blocker.instanceId,blocker.dimension,index])}>
    <span>{blocker.tier}: {blocker.reason}</span>{blocker.dimension&&<span> ({blocker.dimension})</span>}{blocker.instanceId&&<> · <bdi>{blocker.instanceId}</bdi></>}
  </li>)}</ul>;
}

type Stickiness={previousInstanceId?:unknown;sticky?:unknown;stickinessSatisfied?:unknown;instanceId?:unknown};
export function PlanningStickiness({row}:{row:Stickiness}){
  const {previousInstanceId,sticky,stickinessSatisfied,instanceId}=row;
  if(sticky===false&&previousInstanceId===null&&stickinessSatisfied===false)return <span>No previous sender reported</span>;
  if(sticky!==true||typeof previousInstanceId!=="string"||!previousInstanceId||typeof stickinessSatisfied!=="boolean")return <span>Stickiness details unavailable</span>;
  if(typeof instanceId==="string"?(instanceId===previousInstanceId)!==stickinessSatisfied:stickinessSatisfied)return <span>Stickiness details unavailable</span>;
  return <span>Previous sender: <bdi>{previousInstanceId}</bdi> · {stickinessSatisfied?"Matched":"Not matched"}</span>;
}

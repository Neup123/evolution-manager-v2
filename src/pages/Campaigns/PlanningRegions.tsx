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
  const valid=Array.isArray(numbers)&&numbers.every(validNumber)&&new Set(numbers.map(row=>row.instanceId)).size===numbers.length;
  return <section aria-label="Assignments by language and region" className="space-y-2 rounded-lg border p-3">
    <h3 className="font-semibold">Assignments by language and region</h3>
    {!valid?<p role="status" className="text-sm text-muted-foreground">Language and region breakdown is unavailable from this server.</p>:numbers.every(row=>row.breakdown.length===0)?<p className="text-sm">No assigned recipients in this breakdown.</p>:<>
      <p className="text-sm text-muted-foreground">Snapshot only; assignments can change before sending.</p>
      <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Region</th><th scope="col">Recipients</th></tr></thead><tbody>
        {numbers.flatMap(row=>row.breakdown.map(item=><tr key={JSON.stringify([row.instanceId,item.language,item.region])} className="border-t"><td><bdi>{row.instanceId}</bdi></td><td><bdi>{item.language}</bdi></td><td>{item.region===null?"Not reported":<bdi>{item.region}</bdi>}</td><td>{item.recipients}</td></tr>))}
      </tbody></table></div>
    </>}
  </section>;
}

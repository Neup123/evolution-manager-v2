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
  const valid=Array.isArray(numbers)&&numbers.every(validPlan)&&new Set(numbers.map(row=>row.instanceId)).size===numbers.length;
  return <section aria-label="Sending number capacity" className="space-y-2 rounded-lg border p-3">
    <h3 className="font-semibold">Sending number capacity</h3>
    {!valid?<p role="status" className="text-sm text-muted-foreground">Capacity details are unavailable from this server.</p>:numbers.length===0?<p className="text-sm">No sending numbers in this snapshot.</p>:<>
      <p className="text-sm text-muted-foreground">Cold-opening counts are a snapshot. Projected counts do not reserve capacity.</p>
      <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">Sending number ID</th><th scope="col">Private cap</th><th scope="col">Campaign cap</th><th scope="col">Effective cap</th><th scope="col">Used today</th><th scope="col">Remaining now</th><th scope="col">Planned openings</th><th scope="col">Projected remaining</th></tr></thead><tbody>
        {numbers.map(row=><tr key={row.instanceId} className="border-t"><td><bdi>{row.instanceId}</bdi></td><td>{row.privateDailyCap===null?"Not set":row.privateDailyCap}</td><td>{row.campaignDailyCap}</td><td>{row.effectiveCap}</td><td>{row.coldOpeningsUsed}</td><td>{row.remaining}</td><td>{row.projectedColdOpenings}</td><td>{row.projectedRemaining}</td></tr>)}
      </tbody></table></div>
    </>}
  </section>;
}

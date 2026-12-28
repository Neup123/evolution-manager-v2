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
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Capacity table"><table className="w-full min-w-[60rem] text-start text-sm"><thead><tr><th scope="col" className="whitespace-nowrap px-3 py-2 text-start">Sending number ID</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Private cap</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Campaign cap</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Effective cap</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Used today</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Remaining now</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Planned openings</th><th scope="col" className="whitespace-nowrap px-3 py-2 text-end">Projected remaining</th></tr></thead><tbody>
        {numbers.map(row=><tr key={row.instanceId} className="border-t"><td className="px-3 py-2 text-start"><bdi>{row.instanceId}</bdi></td><td className="px-3 py-2 text-end tabular-nums">{row.privateDailyCap===null?"Not set":row.privateDailyCap}</td><td className="px-3 py-2 text-end tabular-nums">{row.campaignDailyCap}</td><td className="px-3 py-2 text-end tabular-nums">{row.effectiveCap}</td><td className="px-3 py-2 text-end tabular-nums">{row.coldOpeningsUsed}</td><td className="px-3 py-2 text-end tabular-nums">{row.remaining}</td><td className="px-3 py-2 text-end tabular-nums">{row.projectedColdOpenings}</td><td className="px-3 py-2 text-end tabular-nums">{row.projectedRemaining}</td></tr>)}
      </tbody></table></div>
    </>}
  </section>;
}

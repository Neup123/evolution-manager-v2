import { PlanningQuotas } from "./PlanningQuotas";
import { PlanningRegions } from "./PlanningRegions";
import { PlanningCapBlocks } from "./PlanningCapBlocks";
import { PlanningBlockers } from "./PlanningBlockers";
import { PlanningStickiness } from "./PlanningStickiness";

type Assignment={phone:string;outreachCategory?:unknown;blockers?:unknown;capBlocks?:unknown;previousInstanceId?:unknown;sticky?:unknown;stickinessSatisfied?:unknown}&({instanceId:string;language:string}|{excluded:string});
function outreachLabel(value:unknown):string {
  switch(value){
    case "NEW": return "New";
    case "DORMANT": return "Dormant";
    case "ENGAGED": return "Engaged";
    case "NON_DIRECT": return "Non-direct";
    default: return "Category unavailable";
  }
}
export type Preview={asOf:string;recipientCount:number;assignedCount:number;assignments:Assignment[];numbers?:unknown};

export function PlanningSnapshot({snapshot}:{snapshot:Preview}){
  const groups=new Map<string,Map<string,number>>();
  for(const row of snapshot.assignments){
    if(!("instanceId" in row))continue;
    const languages=groups.get(row.instanceId)??new Map<string,number>();
    languages.set(row.language,(languages.get(row.language)??0)+1);
    groups.set(row.instanceId,languages);
  }
  return <>
        <p>Snapshot: <time dateTime={snapshot.asOf}><bdi dir="ltr">{snapshot.asOf}</bdi></time></p>
        <dl className="flex flex-wrap gap-4"><div><dt>Recipients</dt><dd>{snapshot.recipientCount}</dd></div><div><dt>Assigned</dt><dd>{snapshot.assignedCount}</dd></div></dl>
        <PlanningQuotas numbers={snapshot.numbers}/>
        <PlanningRegions numbers={snapshot.numbers}/>
        {groups.size>0&&<section aria-label="Assignments by sending number" className="rounded-lg border p-3 space-y-2"><h3 className="font-semibold">Assignments by sending number</h3><div className="overflow-x-auto"><table className="w-full text-sm text-start"><thead><tr><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Recipients</th></tr></thead><tbody>{Array.from(groups).flatMap(([sender,languages])=>Array.from(languages).map(([language,count])=><tr key={JSON.stringify([sender,language])} className="border-t"><td><bdi>{sender}</bdi></td><td><bdi>{language}</bdi></td><td>{count}</td></tr>))}</tbody></table></div></section>}
        <p className="text-sm text-muted-foreground">Outreach category is reported by the preview; category alone does not determine capacity use.</p>
        <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">Recipient</th><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Outreach category</th><th scope="col">Exclusion reason</th><th scope="col">Reported blockers</th><th scope="col">Previous sender</th><th scope="col">Reported cap constraints</th></tr></thead><tbody>{snapshot.assignments.map(row=><tr key={row.phone} className="border-t"><td><bdi dir="ltr">{row.phone}</bdi></td><td>{"instanceId" in row?row.instanceId:"—"}</td><td>{"language" in row?row.language:"—"}</td><td>{"instanceId" in row?outreachLabel(row.outreachCategory):"—"}</td><td>{"excluded" in row?row.excluded:"—"}</td><td>{"excluded" in row?<PlanningBlockers blockers={row.blockers}/>:"—"}</td><td><PlanningStickiness row={row}/></td><td>{"excluded" in row?<PlanningCapBlocks blocks={row.capBlocks}/>:"—"}</td></tr>)}</tbody></table></div>
        {!snapshot.assignments.length&&<p>No recipients in this snapshot.</p>}
  </>;
}

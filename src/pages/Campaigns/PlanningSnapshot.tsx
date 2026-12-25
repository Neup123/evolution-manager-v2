type Assignment={phone:string}&({instanceId:string;language:string}|{excluded:string});
export type Preview={asOf:string;recipientCount:number;assignedCount:number;assignments:Assignment[]};

export function PlanningSnapshot({snapshot}:{snapshot:Preview}){
  return <>
        <p>Snapshot: <time dateTime={snapshot.asOf}><bdi dir="ltr">{snapshot.asOf}</bdi></time></p>
        <dl className="flex flex-wrap gap-4"><div><dt>Recipients</dt><dd>{snapshot.recipientCount}</dd></div><div><dt>Assigned</dt><dd>{snapshot.assignedCount}</dd></div></dl>
        <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">Recipient</th><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Exclusion reason</th></tr></thead><tbody>{snapshot.assignments.map(row=><tr key={row.phone} className="border-t"><td><bdi dir="ltr">{row.phone}</bdi></td><td>{"instanceId" in row?row.instanceId:"—"}</td><td>{"language" in row?row.language:"—"}</td><td>{"excluded" in row?row.excluded:"—"}</td></tr>)}</tbody></table></div>
        {!snapshot.assignments.length&&<p>No recipients in this snapshot.</p>}
  </>;
}

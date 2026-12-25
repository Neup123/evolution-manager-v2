import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";

type Assignment={phone:string}&({instanceId:string;language:string}|{excluded:string});
type Preview={asOf:string;recipientCount:number;assignedCount:number;assignments:Assignment[]};

export function PlanningPreview({campaigns}:{campaigns:{id:string;name:string}[]}){
  const [chosen,setChosen]=useState("");
  const id=campaigns.some(c=>c.id===chosen)?chosen:campaigns[0]?.id??"";
  const preview=useQuery({queryKey:["campaign-preview",id],enabled:!!id,retry:false,queryFn:async():Promise<Preview>=>{
    const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id)+"/preview");
    if(!Array.isArray(data?.assignments)||typeof data.asOf!=="string"||!Number.isFinite(data.recipientCount)||!Number.isFinite(data.assignedCount))throw new Error("Invalid preview response");
    return data;
  }});
  return <section aria-label="Planning preview" className="space-y-4">
    <h2 className="font-semibold">Planning preview</h2>
    <p className="text-sm text-muted-foreground">Read-only snapshot. Assignments are not locked and may change before sending.</p>
    {!id?<p>No saved campaign available for preview.</p>:<>
      <div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-sm">Preview campaign<select className="rounded border bg-background p-2" value={id} onChange={e=>setChosen(e.target.value)}>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><Button disabled={preview.isFetching} onClick={()=>preview.refetch()}>Refresh preview</Button></div>
      {preview.isFetching?<p role="status">Loading preview…</p>:preview.isError?<p role="alert">Planning preview unavailable.</p>:preview.data&&<>
        <p>Snapshot: <bdi>{preview.data.asOf}</bdi></p>
        <dl className="flex flex-wrap gap-4"><div><dt>Recipients</dt><dd>{preview.data.recipientCount}</dd></div><div><dt>Assigned</dt><dd>{preview.data.assignedCount}</dd></div></dl>
        <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">Recipient</th><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Exclusion reason</th></tr></thead><tbody>{preview.data.assignments.map(row=><tr key={row.phone} className="border-t"><td><bdi dir="ltr">{row.phone}</bdi></td><td>{"instanceId" in row?row.instanceId:"—"}</td><td>{"language" in row?row.language:"—"}</td><td>{"excluded" in row?row.excluded:"—"}</td></tr>)}</tbody></table></div>
        {!preview.data.assignments.length&&<p>No recipients in this snapshot.</p>}
      </>}
    </>}
  </section>;
}

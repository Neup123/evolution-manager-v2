import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";

type Item={id:string;name?:string;state?:string};
type Definition={id:string;name:string;defaultDailyCap:number;cooldownDays:number;fallbackLanguage:string;templates:Record<string,{text:string;buttons?:{id:string;label:string}[]}>;variableDefaults:Record<string,string>};
const field="rounded border bg-background p-2";
export function ManageCampaigns({campaigns,onChanged}:{campaigns:Item[];onChanged:()=>void}){
  const [id,setId]=useState("");const [name,setName]=useState("");const [cap,setCap]=useState("");const [cooldown,setCooldown]=useState("");
  const [templates,setTemplates]=useState<Definition["templates"]>({});const [defaults,setDefaults]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [confirm,setConfirm]=useState(false);
  const selected=campaigns.find(c=>c.id===id);
  const query=useQuery({queryKey:["campaign-manage",id],enabled:!!id,retry:false,queryFn:async()=>{
    const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id));
    if(data?.id!==id||typeof data.name!=="string"||!data.templates||!data.variableDefaults)throw Error("Invalid campaign");return data as Definition;
  }});
  function edit(){if(!query.data)return;setName(query.data.name);setCap(String(query.data.defaultDailyCap));setCooldown(String(query.data.cooldownDays));setTemplates(structuredClone(query.data.templates));setDefaults({...query.data.variableDefaults});setError("");setNotice("");}
  const [editing,setEditing]=useState(false);
  function begin(){edit();setEditing(true);}
  function choose(value:string){setId(value);setEditing(false);setConfirm(false);setError("");setNotice("");}
  const valid=name.trim()!==""&&cap!==""&&cooldown!==""&&Number.isSafeInteger(Number(cap))&&Number(cap)>=0&&Number.isSafeInteger(Number(cooldown))&&Number(cooldown)>=0&&Object.values(templates).every(t=>!!t.text.trim());
  async function save(){if(!valid||busy)return;setBusy(true);setError("");try{await apiGlobal.patch("/campaigns/"+encodeURIComponent(id),{name:name.trim(),defaultDailyCap:Number(cap),cooldownDays:Number(cooldown),templates,variableDefaults:defaults});await query.refetch();onChanged();setEditing(false);setNotice("Draft saved.");}catch{setError("Could not confirm the save. Reload the campaign before retrying.");}finally{setBusy(false);}}
  async function remove(){if(!confirm||busy)return;setBusy(true);setError("");try{await apiGlobal.delete("/campaigns/"+encodeURIComponent(id));setEditing(false);setConfirm(false);setId("");onChanged();setNotice("Draft deleted. Related records are retained.");}catch{setError("Could not delete the draft. Reload before retrying.");}finally{setBusy(false);}}
  return <section aria-label="Manage campaigns" className="space-y-4"><h2 className="font-semibold">Manage campaigns</h2><label className="grid gap-1">Campaign<select aria-label="Campaign" className={field} value={id} onChange={e=>choose(e.target.value)}><option value="">Select a campaign</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name||c.id} · {c.state||"unknown"}</option>)}</select></label>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}{query.isFetching&&<p role="status">Loading campaign…</p>}{query.isError&&<><p role="alert">Campaign unavailable.</p><Button onClick={()=>query.refetch()}>Retry</Button></>}
    {query.data&&selected&&<><p>State: {selected.state||"unknown"}</p>{selected.state!=="draft"?<p>Only drafts can be edited or deleted.</p>:<><Button disabled={busy||editing} onClick={begin}>Edit draft</Button><Button disabled={busy} variant="outline" onClick={()=>setConfirm(true)}>Delete draft</Button>{confirm&&<div role="group" aria-label="Confirm deletion"><p>Delete this draft? Related records are retained.</p><Button disabled={busy} onClick={remove}>Confirm delete</Button><Button disabled={busy} variant="outline" onClick={()=>setConfirm(false)}>Cancel</Button></div>}</>}
    {editing&&selected.state==="draft"&&<fieldset disabled={busy} className="space-y-3"><label className="grid gap-1">Campaign name<input className={field} value={name} onChange={e=>setName(e.target.value)}/></label><label className="grid gap-1">Daily cap per number<input className={field} type="number" min="0" value={cap} onChange={e=>setCap(e.target.value)}/></label><label className="grid gap-1">Cooldown days<input className={field} type="number" min="0" value={cooldown} onChange={e=>setCooldown(e.target.value)}/></label>{Object.entries(templates).map(([lang,t])=><label key={lang} className="grid gap-1">Template ({lang})<textarea className={field} dir="auto" value={t.text} onChange={e=>setTemplates(old=>({...old,[lang]:{...old[lang],text:e.target.value}}))}/></label>)}{Object.entries(defaults).map(([key,value])=><label key={key} className="grid gap-1">Default: {key}<input className={field} value={value} onChange={e=>setDefaults(old=>({...old,[key]:e.target.value}))}/></label>)}<Button disabled={!valid} onClick={save}>Save changes</Button><Button variant="outline" onClick={()=>setEditing(false)}>Cancel edit</Button></fieldset>}</>}
  </section>;
}

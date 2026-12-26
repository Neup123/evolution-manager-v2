import { useState } from "react";
import { Button } from "@evoapi/design-system/button";

export type CampaignButton={id:string;label:string};
export function CampaignButtons({language,buttons,onChange}:{language:string;buttons:CampaignButton[];onChange:(buttons:CampaignButton[])=>void}){
  const [id,setId]=useState("");
  const [label,setLabel]=useState("");
  const nextId=id.trim();
  const nextLabel=label.trim();
  const uniqueButtons=Array.from(new Map(buttons.map(button=>[button.id,button])).values());
  const duplicate=uniqueButtons.some(button=>button.id===nextId);
  return <fieldset className="space-y-3 rounded-lg border p-4">
    <legend className="px-1 font-semibold">Optional buttons ({language})</legend>
    <p className="text-sm text-muted-foreground">Buttons are optional and configured per language. Buttons are saved with the campaign when you choose Save campaign.</p>
    {uniqueButtons.length===0?<p className="text-sm">No buttons: text-only message.</p>:<ul className="space-y-2">{uniqueButtons.map(button=><li key={button.id} className="flex flex-wrap items-center gap-2 rounded border p-2"><span dir="auto">{button.label}</span><small><bdi dir="ltr">{button.id}</bdi></small><Button type="button" variant="outline" aria-label={"Remove button "+button.id} onClick={()=>onChange(uniqueButtons.filter(item=>item.id!==button.id))}>Remove</Button></li>)}</ul>}
    <div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-sm">Button ID<input className="rounded border bg-background p-2" dir="ltr" value={id} onChange={e=>setId(e.target.value)}/></label><label className="grid gap-1 text-sm">Button label<input className="rounded border bg-background p-2" dir="auto" value={label} onChange={e=>setLabel(e.target.value)}/></label></div>
    {duplicate&&<p role="alert" className="text-sm">Button IDs must be unique within this language.</p>}
    <Button type="button" variant="outline" disabled={!nextId||!nextLabel||duplicate} onClick={()=>{onChange([...uniqueButtons,{id:nextId,label:nextLabel}]);setId("");setLabel("");}}>Add button</Button>
  </fieldset>;
}

import { useState } from "react";
import { Button } from "@evoapi/design-system/button";

export type QuickReply={language:string;text:string};
export function QuickReplies({language,items,onAdd,onRemove,onInsert,disabled}:{language:string;items:QuickReply[];onAdd:(item:QuickReply)=>void;onRemove:(item:QuickReply)=>void;onInsert:(text:string)=>void;disabled:boolean}){
  const [text,setText]=useState("");
  const matching=items.filter(item=>item.language===language);
  const value=text.trim();
  return <details className="rounded border p-2 text-sm"><summary className="cursor-pointer">Quick replies ({language||"unknown language"})</summary>
    <p className="my-2 text-xs text-muted-foreground">Saved in this browser for this server. Insert into the reply draft for review before sending.</p>
    {!language?<p>Recipient language unavailable.</p>:<>
      {matching.map(item=><div key={item.text} className="my-2 flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={disabled} onClick={()=>onInsert(item.text)}><span dir="auto" className="whitespace-pre-wrap">{item.text}</span></Button><Button type="button" variant="outline" disabled={disabled} aria-label={"Remove quick reply: "+item.text} onClick={()=>onRemove(item)}>Remove</Button></div>)}
      <label className="grid gap-1">New quick reply<textarea className="rounded border bg-background p-2" dir="auto" lang={language} value={text} disabled={disabled} onChange={e=>setText(e.target.value)}/></label>
      <Button type="button" variant="outline" disabled={disabled||!value||matching.some(item=>item.text===value)} onClick={()=>{onAdd({language,text:value});setText("");}}>Add quick reply</Button>
    </>}
  </details>;
}

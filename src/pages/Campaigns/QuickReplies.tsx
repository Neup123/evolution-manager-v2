import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";

export type QuickReply={language:string;text:string};
export function QuickReplies({language,items,onAdd,onRemove,onInsert,disabled}:{language:string;items:QuickReply[];onAdd:(item:QuickReply)=>void;onRemove:(item:QuickReply)=>void;onInsert:(text:string)=>void;disabled:boolean}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.toLowerCase().startsWith("he")?he:i18n.language.toLowerCase().startsWith("el")?el:en;
  const [text,setText]=useState("");
  const matching=items.filter(item=>item.language===language);
  const value=text.trim();
  return <details className="min-w-0 rounded border p-2 text-sm"><summary className="min-h-11 cursor-pointer py-3">{tr("Quick replies","תשובות מהירות","Γρήγορες απαντήσεις")} (<bdi>{language||tr("unknown language","שפה לא ידועה","άγνωστη γλώσσα")}</bdi>)</summary>
    <p className="my-2 text-xs text-muted-foreground">{tr("Saved in this browser for this server. Insert into the reply draft for review before sending.","התשובות נשמרות בדפדפן זה עבור שרת זה. הוסיפו אותן לטיוטת התשובה ובדקו לפני השליחה.","Αποθηκεύονται σε αυτό το πρόγραμμα περιήγησης για αυτόν τον διακομιστή. Εισαγάγετέ τις στο πρόχειρο απάντησης για έλεγχο πριν από την αποστολή.")}</p>
    {!language?<p>{tr("Recipient language unavailable.","שפת הנמען אינה זמינה.","Η γλώσσα του παραλήπτη δεν είναι διαθέσιμη.")}</p>:<>
      {matching.map(item=><div key={item.text} className="my-2 flex min-w-0 flex-wrap gap-2"><Button className="min-h-11 max-w-full whitespace-normal" type="button" variant="outline" disabled={disabled} onClick={()=>onInsert(item.text)}><span dir="auto" className="whitespace-pre-wrap break-words">{item.text}</span></Button><Button className="min-h-11 max-w-full whitespace-normal" type="button" variant="outline" disabled={disabled} aria-label={tr("Remove quick reply: ","הסרת תשובה מהירה: ","Αφαίρεση γρήγορης απάντησης: ")+item.text} onClick={()=>onRemove(item)}>{tr("Remove","הסרה","Αφαίρεση")}</Button></div>)}
      <label className="grid min-w-0 gap-1">{tr("New quick reply","תשובה מהירה חדשה","Νέα γρήγορη απάντηση")}<textarea className="min-h-11 min-w-0 rounded border bg-background p-2" dir="auto" lang={language} value={text} disabled={disabled} onChange={e=>setText(e.target.value)}/></label>
      <Button className="min-h-11 max-w-full whitespace-normal" type="button" variant="outline" disabled={disabled||!value||matching.some(item=>item.text===value)} onClick={()=>{onAdd({language,text:value});setText("");}}>{tr("Add quick reply","הוספת תשובה מהירה","Προσθήκη γρήγορης απάντησης")}</Button>
    </>}
  </details>;
}

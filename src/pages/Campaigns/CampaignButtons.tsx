import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";

export type CampaignButton={id:string;label:string};
export function CampaignButtons({language,buttons,onChange}:{language:string;buttons:CampaignButton[];onChange:(buttons:CampaignButton[])=>void}){
  const {i18n}=useTranslation(); const he=i18n.language.toLowerCase().startsWith("he");
  const tr=(en:string,heb:string,el:string)=>he?heb:i18n.language.toLowerCase().startsWith("el")?el:en;
  const [id,setId]=useState("");
  const [label,setLabel]=useState("");
  const nextId=id.trim();
  const nextLabel=label.trim();
  const duplicate=buttons.some(button=>button.id===nextId);
  const hasExistingDuplicates=new Set(buttons.map(button=>button.id)).size!==buttons.length;
  return <fieldset className="space-y-3 rounded-lg border p-4">
    <legend className="px-1 font-semibold">{tr("Optional buttons","כפתורים אופציונליים","Προαιρετικά κουμπιά")} ({language})</legend>
    <p className="text-sm text-muted-foreground">{tr("Buttons are optional and configured per language. Buttons are saved with the campaign when you choose Save campaign.","כפתורים הם רשות ומוגדרים לכל שפה. הם נשמרים עם הקמפיין בעת שמירתו.","Τα κουμπιά είναι προαιρετικά και ορίζονται ανά γλώσσα. Αποθηκεύονται μαζί με την καμπάνια.")}</p>
    {buttons.length===0?<p className="text-sm">{tr("No buttons: text-only message.","ללא כפתורים: הודעת טקסט בלבד.","Χωρίς κουμπιά: μόνο κείμενο.")}</p>:<ul className="space-y-2">{buttons.map((button,index)=><li key={`${button.id}:${index}`} className="flex flex-wrap items-center gap-2 rounded border p-2"><span dir="auto">{button.label}</span><small><bdi dir="ltr">{button.id}</bdi></small><Button type="button" variant="outline" aria-label={tr("Remove button ","הסרת כפתור ","Αφαίρεση κουμπιού ")+button.id} onClick={()=>onChange(buttons.filter((_,itemIndex)=>itemIndex!==index))}>{tr("Remove","הסרה","Αφαίρεση")}</Button></li>)}</ul>}
    <div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-sm">{tr("Button ID","מזהה כפתור","Αναγνωριστικό κουμπιού")}<input className="rounded border bg-background p-2" dir="ltr" value={id} onChange={e=>setId(e.target.value)}/></label><label className="grid gap-1 text-sm">{tr("Button label","תווית הכפתור","Ετικέτα κουμπιού")}<input className="rounded border bg-background p-2" dir="auto" value={label} onChange={e=>setLabel(e.target.value)}/></label></div>
    {hasExistingDuplicates&&<p role="alert" className="text-sm">{tr("Existing button IDs are duplicated. Remove the unwanted row before saving.","מזהי כפתורים קיימים כפולים. הסירו את השורה המיותרת לפני השמירה.","Υπάρχουν διπλά αναγνωριστικά κουμπιών. Αφαιρέστε τη γραμμή που δεν θέλετε πριν από την αποθήκευση.")}</p>}
    {duplicate&&<p role="alert" className="text-sm">{tr("Button IDs must be unique within this language.","מזהי הכפתורים חייבים להיות ייחודיים בכל שפה.","Τα αναγνωριστικά κουμπιών πρέπει να είναι μοναδικά σε κάθε γλώσσα.")}</p>}
    <Button type="button" variant="outline" disabled={!nextId||!nextLabel||duplicate} onClick={()=>{onChange([...buttons,{id:nextId,label:nextLabel}]);setId("");setLabel("");}}>{tr("Add button","הוספת כפתור","Προσθήκη κουμπιού")}</Button>
  </fieldset>;
}

import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import { isCampaignListShape, validCampaignList, type CampaignList } from "@/lib/campaign-media";

const field="min-h-11 min-w-0 rounded border bg-background p-2";
export function CampaignListFields({language,value,onChange,disabled=false}:{language:string;value?:CampaignList;onChange:(value:CampaignList|undefined)=>void;disabled?:boolean}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.toLowerCase().startsWith("he")?he:i18n.language.toLowerCase().startsWith("el")?el:en;
  const updateSection=(index:number,section:CampaignList["sections"][number])=>value&&onChange({...value,sections:value.sections.map((old,i)=>i===index?section:old)});
  if(value!==undefined&&!isCampaignListShape(value))return <div role="alert" className="space-y-2"><p>{tr("The stored list cannot be edited safely. Review it before replacing it.","לא ניתן לערוך בבטחה את הרשימה השמורה. יש לבדוק אותה לפני החלפתה.","Η αποθηκευμένη λίστα δεν μπορεί να επεξεργαστεί με ασφάλεια. Ελέγξτε την πριν την αντικατάσταση.")}</p>{!disabled&&<Button type="button" variant="outline" onClick={()=>onChange(undefined)}>{tr("Remove invalid list","הסרת רשימה לא תקינה","Αφαίρεση μη έγκυρης λίστας")}</Button>}</div>;
  return <fieldset className="space-y-3 rounded-lg border p-4" disabled={disabled}>
    <legend className="px-1 font-semibold">{tr("Optional choice list","רשימת בחירה אופציונלית","Προαιρετική λίστα επιλογών")} ({language})</legend>
    {!value?<Button type="button" variant="outline" onClick={()=>onChange({title:"",buttonText:tr("Choose","בחירה","Επιλογή"),sections:[{title:"",rows:[{id:"",title:""}]}]})}>{tr("Add list","הוספת רשימה","Προσθήκη λίστας")}</Button>:<>
      <p className="text-sm text-muted-foreground">{tr("Enter a title, section and at least one choice. The message includes the opt-out line. Some recipient apps may not display lists; automatic text fallback is not yet available.","יש להזין כותרת, קבוצה ואפשרות אחת לפחות. ההודעה כוללת את שורת ההסרה. ייתכן שחלק מאפליקציות הנמענים לא יציגו רשימות; חלופה אוטומטית בטקסט עדיין אינה זמינה.","Εισάγετε τίτλο, ενότητα και τουλάχιστον μία επιλογή. Το μήνυμα περιλαμβάνει τη γραμμή εξαίρεσης. Ορισμένες εφαρμογές παραληπτών ενδέχεται να μην εμφανίζουν λίστες· δεν υπάρχει ακόμη αυτόματη εναλλακτική κειμένου.")}</p>
      <label className="grid gap-1 text-sm">{tr("List title","כותרת הרשימה","Τίτλος λίστας")}<input className={field} value={value.title} onChange={e=>onChange({...value,title:e.target.value})}/></label>
      <label className="grid gap-1 text-sm">{tr("Open list button","כפתור פתיחת הרשימה","Κουμπί ανοίγματος λίστας")}<input className={field} value={value.buttonText} onChange={e=>onChange({...value,buttonText:e.target.value})}/></label>
      {value.sections.map((section,index)=><fieldset key={index} className="space-y-2 rounded border p-3"><legend>{tr("Section","קבוצה","Ενότητα")} {index+1}</legend>
        <label className="grid gap-1 text-sm">{tr("Section title","כותרת הקבוצה","Τίτλος ενότητας")}<input className={field} value={section.title} onChange={e=>updateSection(index,{...section,title:e.target.value})}/></label>
        {section.rows.map((row,rowIndex)=><div key={rowIndex} className="grid gap-2 rounded border p-2 sm:grid-cols-2"><label className="grid gap-1 text-sm">{tr("Choice ID","מזהה אפשרות","Αναγνωριστικό επιλογής")}<input className={field} dir="ltr" value={row.id} onChange={e=>updateSection(index,{...section,rows:section.rows.map((old,i)=>i===rowIndex?{...old,id:e.target.value}:old)})}/></label><label className="grid gap-1 text-sm">{tr("Choice label","תווית האפשרות","Ετικέτα επιλογής")}<input className={field} value={row.title} onChange={e=>updateSection(index,{...section,rows:section.rows.map((old,i)=>i===rowIndex?{...old,title:e.target.value}:old)})}/></label><label className="grid gap-1 text-sm">{tr("Choice description (optional)","תיאור האפשרות (רשות)","Περιγραφή επιλογής (προαιρετική)")}<input className={field} value={row.description??""} onChange={e=>updateSection(index,{...section,rows:section.rows.map((old,i)=>{if(i!==rowIndex)return old;const next={...old};if(e.target.value)next.description=e.target.value;else delete next.description;return next;})})}/></label><Button type="button" variant="outline" onClick={()=>updateSection(index,{...section,rows:section.rows.filter((_,i)=>i!==rowIndex)})}>{tr("Remove choice","הסרת אפשרות","Αφαίρεση επιλογής")} {rowIndex+1}</Button></div>)}
        <Button type="button" variant="outline" onClick={()=>updateSection(index,{...section,rows:[...section.rows,{id:"",title:""}]})}>{tr("Add choice","הוספת אפשרות","Προσθήκη επιλογής")}</Button>{" "}<Button type="button" variant="outline" onClick={()=>onChange({...value,sections:value.sections.filter((_,i)=>i!==index)})}>{tr("Remove section","הסרת קבוצה","Αφαίρεση ενότητας")}</Button>
      </fieldset>)}
      {!validCampaignList(value)&&<p role="alert" className="text-sm">{tr("Complete the list and use a unique ID for each choice.","יש להשלים את הרשימה ולהשתמש במזהה ייחודי לכל אפשרות.","Συμπληρώστε τη λίστα και χρησιμοποιήστε μοναδικό αναγνωριστικό για κάθε επιλογή.")}</p>}
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={()=>onChange({...value,sections:[...value.sections,{title:"",rows:[{id:"",title:""}]}]})}>{tr("Add section","הוספת קבוצה","Προσθήκη ενότητας")}</Button><Button type="button" variant="outline" onClick={()=>onChange(undefined)}>{tr("Remove list","הסרת הרשימה","Αφαίρεση λίστας")}</Button></div>
    </>}
  </fieldset>;
}

export function CampaignListPreview({value,render}:{value:CampaignList;render:(text:string)=>string}){
  if(!isCampaignListShape(value))return null;
  return <div className="mt-2 border-t border-emerald-300 pt-2"><p>{render(value.title)}</p>{value.sections.map((section,i)=><div key={i}><strong>{render(section.title)}</strong>{section.rows.map((row,j)=><p key={j}>{render(row.title)}{row.description&&<> — {render(row.description)}</>}</p>)}</div>)}<p className="text-center">{render(value.buttonText)}</p></div>;
}

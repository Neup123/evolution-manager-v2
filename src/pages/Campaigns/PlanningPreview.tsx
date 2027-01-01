import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiGlobal } from "@/lib/queries/api";

import { PlanningSnapshot, type Preview } from "./PlanningSnapshot";
import { formatCampaignDate } from "./campaign-date";
import { campaignTemplateType } from "@/lib/campaign-media";
import { useCampaignMediaPolicy } from "@/lib/queries/campaign-media";

export function PlanningPreview({campaigns}:{campaigns:{id:string;name:string}[]}){
  const { i18n } = useTranslation();
  const language = i18n.language?.split("-")[0];
  const tr = (en: string, he: string, el: string) => language === "he" ? he : language === "el" ? el : en;
  const safetyNotice = language === "he" ? "מספר שמעקב הפניות שלו כבוי אינו נכלל בתכנון קמפיין, כי לא ניתן לוודא את המכסה היומית." : language === "el" ? "Ένας αριθμός αποκλείεται από τον προγραμματισμό αν η παρακολούθηση νέων επαφών είναι απενεργοποιημένη, επειδή δεν μπορεί να ελεγχθεί το ημερήσιο όριο." : "A number is excluded from campaign planning when outreach tracking is disabled, because its daily usage cannot be verified.";
  const [chosen,setChosen]=useState("");
  const id=campaigns.some(c=>c.id===chosen)?chosen:campaigns[0]?.id??"";
  const preview=useQuery({queryKey:["campaign-preview",id],enabled:!!id,retry:false,refetchInterval:15000,refetchOnWindowFocus:true,queryFn:async():Promise<Preview>=>{
    const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id)+"/preview");
    if(!Array.isArray(data?.assignments)||typeof data.asOf!=="string"||!Number.isFinite(data.recipientCount)||!Number.isFinite(data.assignedCount))throw new Error("Invalid preview response");
    if(data.mediaDispatchAvailable!==undefined&&typeof data.mediaDispatchAvailable!=="boolean")throw new Error("Invalid media preview response");
    if(data.mediaPreviewIssues!==undefined&&(!Array.isArray(data.mediaPreviewIssues)||!data.mediaPreviewIssues.every((issue:unknown)=>{
      const row=issue as {phone?:unknown;language?:unknown;reason?:unknown}|null;
      return !!row&&typeof row.phone==="string"&&typeof row.language==="string"&&row.reason==="invalid_media_caption";
    })))throw new Error("Invalid media preview issues");
    return data;
  }});
  const mediaPolicy=useCampaignMediaPolicy(!!preview.data&&(typeof preview.data.mediaDispatchAvailable==="boolean"||
    !!preview.data.mediaPreviewIssues?.length||preview.data.assignments.some(row=>row.template&&campaignTemplateType(row.template)!=="text"))).policy;
  const previewFailure=preview.error as {response?:{status?:number;data?:{reason?:string}}}|null;
  const invalidMediaReference=previewFailure?.response?.status===409&&previewFailure.response.data?.reason==="invalid_media_reference";
  const unavailableMessage=invalidMediaReference?tr(
    "A saved media file reference is invalid or unavailable. Check the file in campaign settings; no recipient preview was verified.",
    "הפניה לקובץ מדיה שמור אינה תקינה או זמינה. בדקו את הקובץ בהגדרות הקמפיין; לא אומתה תצוגה לנמענים.",
    "Μια αποθηκευμένη αναφορά αρχείου πολυμέσων δεν είναι έγκυρη ή διαθέσιμη. Ελέγξτε το αρχείο στις ρυθμίσεις της καμπάνιας· δεν επαληθεύτηκε προεπισκόπηση παραλήπτη."):
    tr("Planning preview unavailable.", "התצוגה המקדימה של התכנון אינה זמינה.", "Η προεπισκόπηση δεν είναι διαθέσιμη.");
  const definition=useQuery({queryKey:["campaign-schedule",id],enabled:!!id,retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id));return data as {startDate?:string;endDate?:string;sendingWindow?:{startHour:number;endHour:number}};}});
  return <section aria-label={tr("Planning preview","תצוגה מקדימה של התכנון","Προεπισκόπηση προγραμματισμού")} className="min-w-0 max-w-full space-y-4">
    <h2 className="font-semibold">{tr("Planning preview", "תצוגה מקדימה של התכנון", "Προεπισκόπηση προγραμματισμού")}</h2>
    <p className="text-sm text-muted-foreground">{tr("Read-only snapshot. Assignments are not locked and may change before sending.", "תמונת מצב לקריאה בלבד. השיוכים אינם נעולים ועשויים להשתנות לפני השליחה.", "Στιγμιότυπο μόνο για ανάγνωση. Οι αναθέσεις μπορεί να αλλάξουν πριν από την αποστολή.")}</p>
    <p className="text-sm text-muted-foreground">{safetyNotice}</p>
    {!id?<p>{tr("No saved campaign available for preview.", "אין קמפיין שמור להצגה מקדימה.", "Δεν υπάρχει αποθηκευμένη καμπάνια για προεπισκόπηση.")}</p>:<>
      <div className="flex min-w-0 flex-wrap items-end gap-2"><label className="grid min-w-0 w-full max-w-sm gap-1 text-sm">{tr("Preview campaign", "קמפיין לתצוגה", "Καμπάνια προεπισκόπησης")}<select aria-label={tr("Preview campaign", "קמפיין לתצוגה", "Καμπάνια προεπισκόπησης")} className="min-h-11 w-full min-w-0 rounded border bg-background p-2" value={id} onChange={e=>setChosen(e.target.value)}>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
      {definition.data&&<p>{tr("Schedule", "לוח זמנים", "Πρόγραμμα")}: {definition.data.startDate ? formatCampaignDate(definition.data.startDate,i18n.language) : tr("No start date", "ללא תאריך התחלה", "Χωρίς ημερομηνία έναρξης")} – {definition.data.endDate ? formatCampaignDate(definition.data.endDate,i18n.language) : tr("No end date", "ללא תאריך סיום", "Χωρίς ημερομηνία λήξης")}; <bdi dir="ltr">{String(definition.data.sendingWindow?.startHour ?? 9).padStart(2,"0")}:00–{String(definition.data.sendingWindow?.endHour ?? 22).padStart(2,"0")}:00</bdi> {tr("recipient time. Shabbat restrictions apply.", "לפי שעון הנמען. מגבלות שבת חלות.", "στην ώρα του παραλήπτη. Ισχύουν οι περιορισμοί του Σαββάτου.")}</p>}
      {preview.isFetching?<p role="status">{tr("Loading preview…", "טוען תצוגה מקדימה…", "Φόρτωση προεπισκόπησης…")}</p>:preview.isError?<div role="alert" className="flex flex-wrap items-center gap-2"><span>{unavailableMessage}</span><button type="button" className="min-h-11 rounded border px-3" onClick={()=>preview.refetch()}>{tr("Retry", "נסה שוב", "Δοκιμή ξανά")}</button></div>:preview.data&&<>
        <PlanningSnapshot snapshot={preview.data} mediaPolicy={mediaPolicy}/>
      </>}
    </>}
  </section>;
}

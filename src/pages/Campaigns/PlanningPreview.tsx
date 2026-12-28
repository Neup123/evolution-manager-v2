import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiGlobal } from "@/lib/queries/api";

import { PlanningSnapshot, type Preview } from "./PlanningSnapshot";

export function PlanningPreview({campaigns}:{campaigns:{id:string;name:string}[]}){
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage?.split("-")[0];
  const safetyNotice = language === "he" ? "מספר שהגנת האוטומציה או מעקב הפניות שלו כבויים אינו נכלל בתכנון קמפיין, כי לא ניתן לוודא את המכסה היומית." : language === "el" ? "Ένας αριθμός αποκλείεται από τον προγραμματισμό αν η προστασία αυτοματισμού ή η παρακολούθηση νέων επαφών είναι απενεργοποιημένη, επειδή δεν μπορεί να ελεγχθεί το ημερήσιο όριο." : "A number is excluded from campaign planning when automation protection or outreach tracking is disabled, because its daily usage cannot be verified.";
  const [chosen,setChosen]=useState("");
  const id=campaigns.some(c=>c.id===chosen)?chosen:campaigns[0]?.id??"";
  const preview=useQuery({queryKey:["campaign-preview",id],enabled:!!id,retry:false,refetchInterval:15000,refetchOnWindowFocus:true,queryFn:async():Promise<Preview>=>{
    const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id)+"/preview");
    if(!Array.isArray(data?.assignments)||typeof data.asOf!=="string"||!Number.isFinite(data.recipientCount)||!Number.isFinite(data.assignedCount))throw new Error("Invalid preview response");
    return data;
  }});
  const definition=useQuery({queryKey:["campaign-schedule",id],enabled:!!id,retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id));return data as {startDate?:string;endDate?:string;sendingWindow?:{startHour:number;endHour:number}};}});
  return <section aria-label="Planning preview" className="space-y-4">
    <h2 className="font-semibold">Planning preview</h2>
    <p className="text-sm text-muted-foreground">Read-only snapshot. Assignments are not locked and may change before sending.</p>
    <p className="text-sm text-muted-foreground">{safetyNotice}</p>
    {!id?<p>No saved campaign available for preview.</p>:<>
      <div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-sm">Preview campaign<select className="rounded border bg-background p-2" value={id} onChange={e=>setChosen(e.target.value)}>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
      {definition.data&&<p>Schedule: {definition.data.startDate ?? "No start date"} – {definition.data.endDate ?? "No end date"}; {String(definition.data.sendingWindow?.startHour ?? 9).padStart(2,"0")}:00–{String(definition.data.sendingWindow?.endHour ?? 22).padStart(2,"0")}:00 recipient time. Shabbat restrictions apply.</p>}
      {preview.isFetching?<p role="status">Loading preview…</p>:preview.isError?<p role="alert">Planning preview unavailable.</p>:preview.data&&<>
        <PlanningSnapshot snapshot={preview.data}/>
      </>}
    </>}
  </section>;
}

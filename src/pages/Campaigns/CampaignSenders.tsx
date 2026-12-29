import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";

type Sender={id:string;name:string;enrolled:boolean;selected:boolean;ready:boolean};
export function CampaignSenders({campaignId}:{campaignId:string}) {
  const {i18n}=useTranslation(); const tr=(en:string,he:string,el:string)=>i18n.language.startsWith("he")?he:i18n.language.startsWith("el")?el:en;
  const [busy,setBusy]=useState(""); const [error,setError]=useState(false);
  const query=useQuery({queryKey:["campaign-senders",campaignId],queryFn:async()=>{
    const {data}=await apiGlobal.get(`/campaigns/${encodeURIComponent(campaignId)}/senders`);
    if(!Array.isArray(data?.senders))throw Error("Invalid senders");return data.senders as Sender[];
  }});
  const enroll=async(id:string)=>{setBusy(id);setError(false);try{await apiGlobal.post(`/campaigns/${encodeURIComponent(campaignId)}/senders/${encodeURIComponent(id)}/enroll`);await query.refetch();}catch{setError(true);}finally{setBusy("");}};
  return <section className="space-y-2 rounded border p-3" aria-label={tr("Campaign numbers","מספרי הקמפיין","Αριθμοί καμπάνιας")}>
    <h3 className="font-medium">{tr("Campaign numbers","מספרי הקמפיין","Αριθμοί καμπάνιας")}</h3>
    <p>{tr("Numbers connected after the campaign starts need explicit approval. Attach the final safety and warm-up template first.","מספר שחובר אחרי תחילת הקמפיין דורש אישור מפורש. יש לחבר תחילה את תבנית הבטיחות והחימום הסופית.","Οι αριθμοί που συνδέονται μετά την έναρξη χρειάζονται ρητή έγκριση. Συνδέστε πρώτα το τελικό πρότυπο ασφάλειας και προθέρμανσης.")}</p>
    {(query.isError||error)&&<p role="alert">{tr("Could not load or approve the number. Reload and retry.","לא ניתן לטעון או לאשר את המספר. יש לרענן ולנסות שוב.","Δεν ήταν δυνατή η φόρτωση ή έγκριση. Επαναλάβετε.")}</p>}
    {query.isLoading&&<p role="status">{tr("Loading numbers…","טוען מספרים…","Φόρτωση αριθμών…")}</p>}
    {query.data?.map(s=><div key={s.id} className="flex flex-wrap items-center gap-2"><bdi>{s.name}</bdi><span>{s.enrolled?tr("Approved","מאושר","Εγκεκριμένος"):!s.selected?tr("Not selected","לא נבחר","Δεν επιλέχθηκε"):!s.ready?tr("Not ready","לא מוכן","Μη έτοιμος"):tr("Awaiting approval","ממתין לאישור","Αναμένει έγκριση")}</span>{!s.enrolled&&s.selected&&<Button type="button" disabled={!s.ready||!!busy} onClick={()=>enroll(s.id)}>{tr("Approve number","אישור מספר","Έγκριση αριθμού")}</Button>}</div>)}
  </section>;
}

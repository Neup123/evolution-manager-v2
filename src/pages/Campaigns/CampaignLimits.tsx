import { useTranslation } from "react-i18next";
import { UtcDateTimeInput } from "@/components/ui/utc-date-time-input";

export type LimitDraft={hourly:string;startedAt:string;dailyCaps:string};
export const emptyLimits:LimitDraft={hourly:"",startedAt:"",dailyCaps:""};
export function parseLimits(value:LimitDraft):{hourlyCap?:number;warmup?:{startedAt:string;dailyCaps:number[]}}|null {
  const result:{hourlyCap?:number;warmup?:{startedAt:string;dailyCaps:number[]}}={};
  if(value.hourly){const n=Number(value.hourly);if(!Number.isSafeInteger(n)||n<1||n>1000000)return null;result.hourlyCap=n;}
  if(value.startedAt||value.dailyCaps){
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value.startedAt))return null;
    const date=new Date(value.startedAt);if(!Number.isFinite(date.getTime())||date.toISOString()!==(value.startedAt.length===20?value.startedAt.replace("Z",".000Z"):value.startedAt))return null;
    const parts=value.dailyCaps.split(",").map(x=>x.trim());if(!parts.length||parts.length>366||parts.some(x=>!/^\d+$/.test(x)))return null;
    const caps=parts.map(Number);if(caps.some((n,i)=>!Number.isSafeInteger(n)||n>100000||(i>0&&n<caps[i-1])))return null;
    result.warmup={startedAt:value.startedAt,dailyCaps:caps};
  }
  return result;
}
export function CampaignLimits({value,onChange}:{value:LimitDraft;onChange:(value:LimitDraft)=>void}){
  const {i18n}=useTranslation();const tr=(en:string,he:string,el:string)=>i18n.language.startsWith("he")?he:i18n.language.startsWith("el")?el:en;
  const field="min-h-11 min-w-0 w-full rounded border bg-background p-2";
  return <fieldset className="space-y-2 rounded border p-3"><legend>{tr("Campaign sending limits per number","מגבלות קמפיין לכל מספר","Όρια καμπάνιας ανά αριθμό")}</legend>
    <p className="text-sm">{tr("Leave blank to inherit. Campaign limits only tighten number limits. The hourly cap counts all sends by the number; warm-up caps count distinct new or dormant recipients in rolling 24-hour periods.","השאירו ריק כדי לרשת. מגבלות הקמפיין רק מחמירות את מגבלות המספר. המכסה השעתית סופרת את כל שליחות המספר; החימום סופר נמענים חדשים או לא פעילים ב־24 שעות מתגלגלות.","Αφήστε κενό για κληρονομιά. Τα όρια καμπάνιας μόνο μειώνουν τα όρια αριθμού. Το ωριαίο όριο μετρά όλες τις αποστολές· η προθέρμανση μετρά νέους ή ανενεργούς παραλήπτες ανά κυλιόμενο 24ωρο.")}</p>
    <label className="grid gap-1">{tr("Hourly cap (optional)","מכסה שעתית (רשות)","Ωριαίο όριο (προαιρετικό)")}<input className={field} type="number" min="1" max="1000000" step="1" value={value.hourly} onChange={e=>onChange({...value,hourly:e.target.value})}/></label>
    <label className="grid gap-1">{tr("Warm-up start (UTC, optional)","תחילת חימום (UTC, רשות)","Έναρξη προθέρμανσης (UTC, προαιρετικό)")}<UtcDateTimeInput className={field} value={value.startedAt} onChange={startedAt=>onChange({...value,startedAt})}/></label>
    <label className="grid gap-1">{tr("Warm-up daily caps, comma-separated","מכסות חימום יומיות, מופרדות בפסיקים","Ημερήσια όρια προθέρμανσης, χωρισμένα με κόμμα")}<input className={field} dir="ltr" placeholder="10, 20, 30" value={value.dailyCaps} onChange={e=>onChange({...value,dailyCaps:e.target.value})}/></label>
    {!parseLimits(value)&&<p role="alert">{tr("Use a UTC start and nondecreasing whole-number caps; the hourly cap must be at least one.","יש להזין תחילה ב־UTC ומכסות שלמות שאינן יורדות; המכסה השעתית חייבת להיות לפחות אחת.","Χρησιμοποιήστε έναρξη UTC και μη φθίνοντα ακέραια όρια· το ωριαίο όριο πρέπει να είναι τουλάχιστον ένα.")}</p>}
  </fieldset>;
}

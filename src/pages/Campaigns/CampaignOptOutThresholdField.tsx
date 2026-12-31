import { useId } from "react";
import { useTranslation } from "react-i18next";
import { campaignThresholdHelp, parseOptOutPercent, thresholdPlaceholder, thresholdValidation } from "@/lib/opt-out-threshold";

export function CampaignOptOutThresholdField({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const {i18n}=useTranslation();
  const language=i18n.language.toLowerCase().split("-")[0];
  const tr=(en:string,he:string,el:string)=>language==="he"?he:language==="el"?el:en;
  const helpId=useId();
  const errorId=useId();
  const inputId=useId();
  const valid=parseOptOutPercent(value).valid;
  return <div className="min-w-0 space-y-1">
    <label htmlFor={inputId} className="block text-sm">{tr("Opt-out pause threshold (%)","סף השהיה בעקבות הסרות (%)","Όριο παύσης εξαιρέσεων (%)")}</label>
    <input id={inputId} className="min-h-11 w-full min-w-0 rounded border bg-background p-2 text-sm" type="text"
      inputMode="decimal" dir="ltr" value={value} placeholder={thresholdPlaceholder(tr)} aria-invalid={!valid}
      aria-describedby={valid?helpId:helpId+" "+errorId} onChange={event=>onChange(event.target.value)} />
    <p id={helpId} data-optout-threshold-help className="text-sm text-muted-foreground">{campaignThresholdHelp(tr)}</p>
    {!valid&&<p id={errorId} role="alert" className="text-sm text-foreground">{thresholdValidation(tr)}</p>}
  </div>;
}

import { useTranslation } from "react-i18next";
type Stickiness={previousInstanceId?:unknown;sticky?:unknown;stickinessSatisfied?:unknown;instanceId?:unknown};
export function PlanningStickiness({row}:{row:Stickiness}){
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.split("-")[0]==="he"?he:i18n.language.split("-")[0]==="el"?el:en;
  const {previousInstanceId,sticky,stickinessSatisfied,instanceId}=row;
  if(sticky===false&&previousInstanceId===null&&stickinessSatisfied===false)return <span>{tr("No previous sender reported","לא דווח שולח קודם","Δεν αναφέρθηκε προηγούμενος αποστολέας")}</span>;
  if(sticky!==true||typeof previousInstanceId!=="string"||!previousInstanceId||typeof stickinessSatisfied!=="boolean")return <span>{tr("Stickiness details unavailable","פרטי השיוך הקודם אינם זמינים","Οι λεπτομέρειες προηγούμενης ανάθεσης δεν είναι διαθέσιμες")}</span>;
  if(typeof instanceId==="string"?(instanceId===previousInstanceId)!==stickinessSatisfied:stickinessSatisfied)return <span>{tr("Stickiness details unavailable","פרטי השיוך הקודם אינם זמינים","Οι λεπτομέρειες προηγούμενης ανάθεσης δεν είναι διαθέσιμες")}</span>;
  return <span>{tr("Previous sender:","שולח קודם:","Προηγούμενος αποστολέας:")} <bdi>{previousInstanceId}</bdi> · {stickinessSatisfied?tr("Matched","תואם","Ταιριάζει"):tr("Not matched","לא תואם","Δεν ταιριάζει")}</span>;
}

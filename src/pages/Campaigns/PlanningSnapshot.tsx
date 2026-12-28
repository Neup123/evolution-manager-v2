import { useVariableCatalog } from "./variable-catalog";
import { formatCampaignDateTime } from "./campaign-date";
import { useTranslation } from "react-i18next";
import { PlanningQuotas } from "./PlanningQuotas";
import { PlanningRegions } from "./PlanningRegions";
import { PlanningCapBlocks } from "./PlanningCapBlocks";
import { PlanningBlockers } from "./PlanningBlockers";
import { PlanningStickiness } from "./PlanningStickiness";

type Assignment={phone:string;timezone?:string|null;sendBlockers?:string[];outreachCategory?:unknown;blockers?:unknown;capBlocks?:unknown;previousInstanceId?:unknown;sticky?:unknown;stickinessSatisfied?:unknown}&({instanceId:string;language:string}|{excluded:string});
function outreachLabel(value:unknown):string {
  switch(value){
    case "NEW": return "New";
    case "DORMANT": return "Dormant";
    case "ENGAGED": return "Engaged";
    case "NON_DIRECT": return "Non-direct";
    default: return "Category unavailable";
  }
}
export type Preview={asOf:string;recipientCount:number;assignedCount:number;assignments:Assignment[];numbers?:unknown;variableSources?:unknown};

function VariableSources({data}:{data:unknown}) {
  const {variableLabel}=useVariableCatalog();
  const {i18n}=useTranslation();
  const valid=data!==null&&typeof data==="object"&&!Array.isArray(data)&&Object.values(data).every(value=>{
    if(!value||typeof value!=="object"||Array.isArray(value))return false;
    const row=value as Record<string,unknown>;
    return ["custom","database","default","unknownStored","missing","unassigned"].every(key=>Number.isSafeInteger(row[key])&&Number(row[key])>=0);
  });
  if(!valid)return <section aria-label="Variable sources"><p role="status">Variable breakdown unavailable.</p></section>;
  const entries=Object.entries(data as Record<string,Record<string,number>>);
  return <section aria-label="Variable sources" className="space-y-2 rounded-lg border p-3"><h3 className="font-semibold">Variable sources</h3>
    <p className="text-sm">Older stored values without provenance are counted as unknown. Excluded recipients are unassigned.</p>
    {entries.length===0?<p>No campaign variables.</p>:<div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th>Variable</th><th>Custom</th><th>Database</th><th>Default</th><th>Unknown stored</th><th>Missing</th><th>Unassigned</th></tr></thead><tbody>{entries.map(([name,row])=><tr key={name}><td>{variableLabel(name,i18n.language)||name}</td><td>{row.custom}</td><td>{row.database}</td><td>{row.default}</td><td>{row.unknownStored}</td><td>{row.missing}</td><td>{row.unassigned}</td></tr>)}</tbody></table></div>}</section>;
}

export function PlanningSnapshot({snapshot}:{snapshot:Preview}){
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage?.split("-")[0];
  const tr = (en:string, he:string, el:string) => locale === "he" ? he : locale === "el" ? el : en;
  const labels = locale === "he" ? { timezone: "אזור זמן", readiness: "חסמים לשליחה", missing: "נדרש מיקום לבדיקת שבת", unknown: "אזור זמן לא ידוע", none: "—" } : locale === "el" ? { timezone: "Ζώνη ώρας", readiness: "Εμπόδια αποστολής", missing: "Απαιτείται τοποθεσία για τον έλεγχο Σαββάτου", unknown: "Άγνωστη ζώνη ώρας", none: "—" } : { timezone: "Time zone", readiness: "Sending blockers", missing: "Location needed for Shabbat check", unknown: "Time zone unknown", none: "—" };
  const groups=new Map<string,Map<string,number>>();
  for(const row of snapshot.assignments){
    if(!("instanceId" in row))continue;
    const languages=groups.get(row.instanceId)??new Map<string,number>();
    languages.set(row.language,(languages.get(row.language)??0)+1);
    groups.set(row.instanceId,languages);
  }
  return <>
        <p>{tr("Snapshot", "תמונת מצב", "Στιγμιότυπο")}: <time dateTime={snapshot.asOf}><bdi>{formatCampaignDateTime(snapshot.asOf,i18n.language)}</bdi></time></p>
        <dl className="flex flex-wrap gap-4"><div><dt>{tr("Recipients", "נמענים", "Παραλήπτες")}</dt><dd>{snapshot.recipientCount}</dd></div><div><dt>{tr("Assigned", "שויכו", "Ανατέθηκαν")}</dt><dd>{snapshot.assignedCount}</dd></div></dl>
        <VariableSources data={snapshot.variableSources}/>
        <PlanningQuotas numbers={snapshot.numbers}/>
        <PlanningRegions numbers={snapshot.numbers}/>
        {groups.size>0&&<section aria-label="Assignments by sending number" className="rounded-lg border p-3 space-y-2"><h3 className="font-semibold">Assignments by sending number</h3><div className="overflow-x-auto"><table className="w-full text-sm text-start"><thead><tr><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Recipients</th></tr></thead><tbody>{Array.from(groups).flatMap(([sender,languages])=>Array.from(languages).map(([language,count])=><tr key={JSON.stringify([sender,language])} className="border-t"><td><bdi>{sender}</bdi></td><td><bdi>{language}</bdi></td><td>{count}</td></tr>))}</tbody></table></div></section>}
        <p className="text-sm text-muted-foreground">Outreach category is reported by the preview; category alone does not determine capacity use.</p>
        <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">Recipient</th><th scope="col">{labels.timezone}</th><th scope="col">{labels.readiness}</th><th scope="col">Sending number ID</th><th scope="col">Language</th><th scope="col">Outreach category</th><th scope="col">Exclusion reason</th><th scope="col">Reported blockers</th><th scope="col">Previous sender</th><th scope="col">Reported cap constraints</th></tr></thead><tbody>{snapshot.assignments.map(row=><tr key={row.phone} className="border-t"><td><bdi dir="ltr">{row.phone}</bdi></td><td><bdi dir="ltr">{row.timezone ?? labels.unknown}</bdi></td><td>{row.sendBlockers?.map(item=>item==="coordinates_missing"?labels.missing:item==="timezone_unknown"?labels.unknown:item).join(", ") || labels.none}</td><td>{"instanceId" in row?row.instanceId:"—"}</td><td>{"language" in row?row.language:"—"}</td><td>{"instanceId" in row?outreachLabel(row.outreachCategory):"—"}</td><td>{"excluded" in row?row.excluded:"—"}</td><td>{"excluded" in row?<PlanningBlockers blockers={row.blockers}/>:"—"}</td><td><PlanningStickiness row={row}/></td><td>{"excluded" in row?<PlanningCapBlocks blocks={row.capBlocks}/>:"—"}</td></tr>)}</tbody></table></div>
        {!snapshot.assignments.length&&<p>{tr("No recipients in this snapshot.", "אין נמענים בתמונת מצב זו.", "Δεν υπάρχουν παραλήπτες σε αυτό το στιγμιότυπο.")}</p>}
  </>;
}

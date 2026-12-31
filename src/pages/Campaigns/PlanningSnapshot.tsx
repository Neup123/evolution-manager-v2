import { useVariableCatalog } from "./variable-catalog";
import { formatCampaignDateTime } from "./campaign-date";
import { useTranslation } from "react-i18next";
import { PlanningQuotas } from "./PlanningQuotas";
import { PlanningRegions } from "./PlanningRegions";
import { PlanningCapBlocks } from "./PlanningCapBlocks";
import { PlanningBlockers } from "./PlanningBlockers";
import { PlanningStickiness } from "./PlanningStickiness";

type Assignment={template?:{text:string;optOutLine?:string};phone:string;timezone?:string|null;sendBlockers?:string[];outreachCategory?:unknown;blockers?:unknown;capBlocks?:unknown;previousInstanceId?:unknown;sticky?:unknown;stickinessSatisfied?:unknown}&({instanceId:string;language:string}|{excluded:string});
function outreachLabel(value:unknown, locale:string):string {
  const values:Record<string,[string,string,string]>={
    NEW:["New","חדש","Νέα επαφή"], DORMANT:["Dormant","לא פעיל","Ανενεργή επαφή"],
    ENGAGED:["Engaged","פעיל","Ενεργή επαφή"], NON_DIRECT:["Non-direct","לא ישיר","Μη άμεση επαφή"],
    unknown:["Category unavailable","הסוג אינו זמין","Η κατηγορία δεν είναι διαθέσιμη"],
  };
  const entry=values[typeof value==="string"?value:""]??values.unknown;
  return entry[locale==="he"?1:locale==="el"?2:0];
}
export type Preview={asOf:string;recipientCount:number;assignedCount:number;assignments:Assignment[];numbers?:unknown;variableSources?:unknown};

function VariableSources({data}:{data:unknown}) {
  const {variableLabel}=useVariableCatalog();
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.split("-")[0]==="he"?he:i18n.language.split("-")[0]==="el"?el:en;
  const valid=data!==null&&typeof data==="object"&&!Array.isArray(data)&&Object.values(data).every(value=>{
    if(!value||typeof value!=="object"||Array.isArray(value))return false;
    const row=value as Record<string,unknown>;
    return ["custom","database","default","unknownStored","missing","unassigned"].every(key=>Number.isSafeInteger(row[key])&&Number(row[key])>=0);
  });
  if(!valid)return <section aria-label="Variable sources"><p role="status">{tr("Variable breakdown unavailable.","פירוט המשתנים אינו זמין.","Η ανάλυση μεταβλητών δεν είναι διαθέσιμη.")}</p></section>;
  const entries=Object.entries(data as Record<string,Record<string,number>>);
  return <section aria-label="Variable sources" className="space-y-2 rounded-lg border p-3"><h3 className="font-semibold">{tr("Variable sources","מקורות משתנים","Πηγές μεταβλητών")}</h3>
    <p className="text-sm">{tr("Older stored values without provenance are counted as unknown. Excluded recipients are unassigned.","ערכים ישנים ללא מקור נספרים כלא ידועים. נמענים שהוחרגו אינם משויכים.","Οι παλιές τιμές χωρίς προέλευση μετρώνται ως άγνωστες. Οι εξαιρούμενοι παραλήπτες δεν ανατίθενται.")}</p>
    {entries.length===0?<p>{tr("No campaign variables.","אין משתני קמפיין.","Δεν υπάρχουν μεταβλητές καμπάνιας.")}</p>:<div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th>{tr("Variable","משתנה","Μεταβλητή")}</th><th>{tr("Custom","מותאם אישית","Προσαρμοσμένο")}</th><th>{tr("Database","מסד נתונים","Βάση δεδομένων")}</th><th>{tr("Default","ברירת מחדל","Προεπιλογή")}</th><th>{tr("Unknown stored","מקור לא ידוע","Άγνωστη προέλευση")}</th><th>{tr("Missing","חסר","Λείπει")}</th><th>{tr("Unassigned","לא משויך","Χωρίς ανάθεση")}</th></tr></thead><tbody>{entries.map(([name,row])=><tr key={name}><td>{variableLabel(name,i18n.language)||name}</td><td>{row.custom}</td><td>{row.database}</td><td>{row.default}</td><td>{row.unknownStored}</td><td>{row.missing}</td><td>{row.unassigned}</td></tr>)}</tbody></table></div>}</section>;
}

export function PlanningSnapshot({snapshot}:{snapshot:Preview}){
  const { i18n } = useTranslation();
  const locale = i18n.language?.split("-")[0];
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
        <section aria-label={tr("Message preview by recipient","תצוגת הודעה לפי נמען","Προεπισκόπηση μηνύματος ανά παραλήπτη")} className="space-y-2 rounded-lg border p-3"><h3 className="font-semibold">{tr("Message preview by recipient","תצוגת הודעה לפי נמען","Προεπισκόπηση μηνύματος ανά παραλήπτη")}</h3>{snapshot.assignments.filter(row=>row.template?.text).map(row=><details key={row.phone}><summary><bdi dir="ltr">{row.phone}</bdi></summary><p dir="auto" className="whitespace-pre-wrap break-words">{row.template?.text}</p></details>)}</section>
        {groups.size>0&&<section aria-label={tr("Assignments by sending number","שיוכים לפי מספר שולח","Αναθέσεις ανά αριθμό αποστολής")} className="rounded-lg border p-3 space-y-2"><h3 className="font-semibold">{tr("Assignments by sending number","שיוכים לפי מספר שולח","Αναθέσεις ανά αριθμό αποστολής")}</h3><div className="overflow-x-auto"><table className="w-full text-sm text-start"><thead><tr><th scope="col">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col">{tr("Language","שפה","Γλώσσα")}</th><th scope="col">{tr("Recipients","נמענים","Παραλήπτες")}</th></tr></thead><tbody>{Array.from(groups).flatMap(([sender,languages])=>Array.from(languages).map(([language,count])=><tr key={JSON.stringify([sender,language])} className="border-t"><td><bdi>{sender}</bdi></td><td><bdi>{language}</bdi></td><td>{count}</td></tr>))}</tbody></table></div></section>}
        <p className="text-sm text-muted-foreground">{tr("Outreach category is reported by the preview; category alone does not determine capacity use.","סוג הפנייה מדווח בתצוגה המקדימה; הסוג לבדו אינו קובע את ניצול הקיבולת.","Η κατηγορία επαφής εμφανίζεται στην προεπισκόπηση· από μόνη της δεν καθορίζει τη χρήση χωρητικότητας.")}</p>
        <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr><th scope="col">{tr("Recipient","נמען","Παραλήπτης")}</th><th scope="col">{labels.timezone}</th><th scope="col">{labels.readiness}</th><th scope="col">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col">{tr("Language","שפה","Γλώσσα")}</th><th scope="col">{tr("Outreach category","סוג פנייה","Κατηγορία επαφής")}</th><th scope="col">{tr("Exclusion reason","סיבת החרגה","Αιτία εξαίρεσης")}</th><th scope="col">{tr("Reported blockers","חסמים שדווחו","Αναφερόμενα εμπόδια")}</th><th scope="col">{tr("Previous sender","שולח קודם","Προηγούμενος αποστολέας")}</th><th scope="col">{tr("Reported cap constraints","מגבלות מכסה שדווחו","Αναφερόμενα όρια")}</th></tr></thead><tbody>{snapshot.assignments.map(row=><tr key={row.phone} className="border-t"><td><bdi dir="ltr">{row.phone}</bdi></td><td><bdi dir="ltr">{row.timezone ?? labels.unknown}</bdi></td><td>{row.sendBlockers?.map(item=>item==="coordinates_missing"?labels.missing:item==="timezone_unknown"?labels.unknown:item).join(", ") || labels.none}</td><td>{"instanceId" in row?row.instanceId:"—"}</td><td>{"language" in row?row.language:"—"}</td><td>{"instanceId" in row?outreachLabel(row.outreachCategory,locale ?? "en"):"—"}</td><td>{"excluded" in row?row.excluded:"—"}</td><td>{"excluded" in row?<PlanningBlockers blockers={row.blockers}/>:"—"}</td><td><PlanningStickiness row={row}/></td><td>{"excluded" in row?<PlanningCapBlocks blocks={row.capBlocks}/>:"—"}</td></tr>)}</tbody></table></div>
        {!snapshot.assignments.length&&<p>{tr("No recipients in this snapshot.", "אין נמענים בתמונת מצב זו.", "Δεν υπάρχουν παραλήπτες σε αυτό το στιγμιότυπο.")}</p>}
  </>;
}

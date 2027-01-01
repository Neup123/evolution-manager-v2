import { useVariableCatalog } from "./variable-catalog";
import { formatCampaignDateTime } from "./campaign-date";
import { useTranslation } from "react-i18next";
import { PlanningQuotas } from "./PlanningQuotas";
import { PlanningRegions } from "./PlanningRegions";
import { PlanningCapBlocks } from "./PlanningCapBlocks";
import { PlanningBlockers } from "./PlanningBlockers";
import { PlanningStickiness } from "./PlanningStickiness";
import { outreachLabel, planningReason } from "./planning-labels";
import { CampaignMediaPreview } from "./CampaignMediaFields";
import { campaignTemplateType, type CampaignMediaPolicy, type CampaignMessageTemplate } from "@/lib/campaign-media";

type Assignment={template?:(CampaignMessageTemplate&{optOutLine?:string});phone:string;timezone?:string|null;sendBlockers?:string[];outreachCategory?:unknown;blockers?:unknown;capBlocks?:unknown;previousInstanceId?:unknown;sticky?:unknown;stickinessSatisfied?:unknown}&({instanceId:string;language:string}|{excluded:string});
export type Preview={asOf:string;recipientCount:number;assignedCount:number;assignments:Assignment[];numbers?:unknown;variableSources?:unknown;mediaDispatchAvailable?:boolean;mediaPreviewIssues?:{phone:string;language:string;reason:"invalid_media_caption"}[]};

function VariableSources({data}:{data:unknown}) {
  const {variableLabel}=useVariableCatalog();
  const {i18n}=useTranslation();
  const tr=(en:string,he:string,el:string)=>i18n.language.split("-")[0]==="he"?he:i18n.language.split("-")[0]==="el"?el:en;
  const valid=data!==null&&typeof data==="object"&&!Array.isArray(data)&&Object.values(data).every(value=>{
    if(!value||typeof value!=="object"||Array.isArray(value))return false;
    const row=value as Record<string,unknown>;
    return ["custom","database","default","unknownStored","missing","unassigned"].every(key=>Number.isSafeInteger(row[key])&&Number(row[key])>=0);
  });
  if(!valid)return <section aria-label={tr("Variable sources","מקורות משתנים","Πηγές μεταβλητών")}><p role="status">{tr("Variable breakdown unavailable.","פירוט המשתנים אינו זמין.","Η ανάλυση μεταβλητών δεν είναι διαθέσιμη.")}</p></section>;
  const entries=Object.entries(data as Record<string,Record<string,number>>);
  return <section aria-label={tr("Variable sources","מקורות משתנים","Πηγές μεταβλητών")} className="space-y-2 rounded-lg border p-3"><h3 className="font-semibold">{tr("Variable sources","מקורות משתנים","Πηγές μεταβλητών")}</h3>
    <p className="text-sm">{tr("Older stored values without provenance are counted as unknown. Excluded recipients are unassigned.","ערכים ישנים ללא מקור נספרים כלא ידועים. נמענים שהוחרגו אינם משויכים.","Οι παλιές τιμές χωρίς προέλευση μετρώνται ως άγνωστες. Οι εξαιρούμενοι παραλήπτες δεν ανατίθενται.")}</p>
    {entries.length===0?<p>{tr("No campaign variables.","אין משתני קמפיין.","Δεν υπάρχουν μεταβλητές καμπάνιας.")}</p>:<><p className="text-xs text-muted-foreground">{tr("Scroll the table sideways to see every column.","גללו את הטבלה לצדדים כדי לראות את כל העמודות.","Σύρετε τον πίνακα οριζόντια για όλες τις στήλες.")}</p><div role="region" tabIndex={0} aria-label={tr("Variable sources table","טבלת מקורות משתנים","Πίνακας πηγών μεταβλητών")} className="min-w-0 max-w-full overflow-x-auto"><table className="w-full min-w-[42rem] text-start text-sm [&_td]:px-2 [&_th]:px-2 [&_td]:py-2 [&_th]:py-2"><thead><tr><th>{tr("Variable","משתנה","Μεταβλητή")}</th><th>{tr("Custom","מותאם אישית","Προσαρμοσμένο")}</th><th>{tr("Database","מסד נתונים","Βάση δεδομένων")}</th><th>{tr("Default","ברירת מחדל","Προεπιλογή")}</th><th>{tr("Unknown stored","מקור לא ידוע","Άγνωστη προέλευση")}</th><th>{tr("Missing","חסר","Λείπει")}</th><th>{tr("Unassigned","לא משויך","Χωρίς ανάθεση")}</th></tr></thead><tbody>{entries.map(([name,row])=><tr key={name}><td>{variableLabel(name,i18n.language)||name}</td><td>{row.custom}</td><td>{row.database}</td><td>{row.default}</td><td>{row.unknownStored}</td><td>{row.missing}</td><td>{row.unassigned}</td></tr>)}</tbody></table></div></>}</section>;
}

export function PlanningSnapshot({snapshot,mediaPolicy}:{snapshot:Preview;mediaPolicy?:CampaignMediaPolicy}){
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
  const hasMedia=typeof snapshot.mediaDispatchAvailable==="boolean"||!!snapshot.mediaPreviewIssues?.length||
    snapshot.assignments.some(row=>row.template&&campaignTemplateType(row.template)!=="text");
  const mediaPolicyReportedAvailable=snapshot.mediaDispatchAvailable===true&&mediaPolicy?.dispatchAvailable===true;
  const hasRenderedMediaCaption=snapshot.assignments.some(row=>{
    const type=campaignTemplateType(row.template);
    return (type==="image"||type==="video"||type==="document")&&typeof row.template?.text==="string"&&!!row.template.text.trim();
  });
  return <>
        {hasMedia&&!mediaPolicyReportedAvailable&&<p role="status" className="rounded border p-3 text-sm text-foreground" data-media-planning-held>{tr("Media campaign sending is not enabled or verified. This is a theoretical planning preview, not permission to start or resume.","שליחת קמפיין מדיה אינה מופעלת או מאומתת. זו תצוגת תכנון תיאורטית, לא אישור להפעיל או לחדש שליחה.","Η αποστολή καμπάνιας πολυμέσων δεν είναι ενεργή ή επαληθευμένη. Αυτή είναι θεωρητική προεπισκόπηση, όχι άδεια έναρξης ή συνέχισης.")}</p>}
        {hasMedia&&mediaPolicyReportedAvailable&&<p role="status" className="rounded border p-3 text-sm text-foreground" data-media-planning-policy-available>{tr(
          "The server reports media sending available for this snapshot. Planning is not permission to start or resume. The actual file, caption and all number and recipient safety checks still apply.",
          "השרת מדווח ששליחת מדיה זמינה בתמונת מצב זו. תכנון אינו אישור להפעלה או לחידוש. הקובץ והכיתוב בפועל וכל בדיקות הבטיחות של המספר והנמען עדיין נדרשים.",
          "Ο διακομιστής αναφέρει διαθέσιμη αποστολή πολυμέσων για αυτό το στιγμιότυπο. Ο προγραμματισμός δεν αποτελεί άδεια έναρξης ή συνέχισης. Εξακολουθούν να ισχύουν το πραγματικό αρχείο, η λεζάντα και όλοι οι έλεγχοι ασφαλείας αριθμού και παραλήπτη.")}</p>}
        {hasMedia&&!hasRenderedMediaCaption&&<p role="status" className="text-sm" data-media-planning-no-rendered-captions>{tr(
          "No media caption was rendered for a recipient in this snapshot. Saved template previews are samples; recipient-specific captions have not been verified here.",
          "לא הופק כיתוב מדיה לנמען בתמונת מצב זו. תצוגות התבניות השמורות הן דוגמאות; כיתובים לפי נמען לא אומתו כאן.",
          "Δεν δημιουργήθηκε λεζάντα πολυμέσων για παραλήπτη σε αυτό το στιγμιότυπο. Οι προεπισκοπήσεις προτύπων είναι δείγματα· οι λεζάντες ανά παραλήπτη δεν έχουν επαληθευτεί εδώ.")}</p>}
        {!!snapshot.mediaPreviewIssues?.length&&<section aria-label={tr("Media caption issues","בעיות בכיתובי מדיה","Προβλήματα λεζάντας πολυμέσων")} className="space-y-2 rounded border p-3"><h3 className="font-semibold">{tr("Media caption issues for these recipients","בעיות בכיתובי המדיה לנמענים אלה","Προβλήματα λεζάντας πολυμέσων για αυτούς τους παραλήπτες")}</h3><ul>{snapshot.mediaPreviewIssues.map((issue,index)=><li key={JSON.stringify([issue.phone,issue.language,index])} className="flex flex-wrap gap-2 text-sm"><bdi dir="ltr">{issue.phone}</bdi><bdi dir="ltr">{issue.language}</bdi>{planningReason(issue.reason,i18n.language)}</li>)}</ul></section>}
        <p>{tr("Snapshot", "תמונת מצב", "Στιγμιότυπο")}: <time dateTime={snapshot.asOf}><bdi>{formatCampaignDateTime(snapshot.asOf,i18n.language)}</bdi></time></p>
        <dl className="flex flex-wrap gap-4"><div><dt>{tr("Recipients", "נמענים", "Παραλήπτες")}</dt><dd>{snapshot.recipientCount}</dd></div><div><dt>{tr("Assigned", "שויכו", "Ανατέθηκαν")}</dt><dd>{snapshot.assignedCount}</dd></div></dl>
        <VariableSources data={snapshot.variableSources}/>
        <PlanningQuotas numbers={snapshot.numbers}/>
        <PlanningRegions numbers={snapshot.numbers}/>
        <section aria-label={tr("Message preview by recipient","תצוגת הודעה לפי נמען","Προεπισκόπηση μηνύματος ανά παραλήπτη")} className="space-y-2 rounded-lg border p-3"><h3 className="font-semibold">{tr("Message preview by recipient","תצוגת הודעה לפי נמען","Προεπισκόπηση μηνύματος ανά παραλήπτη")}</h3>{snapshot.assignments.filter(row=>row.template?.text).map(row=><details key={row.phone}><summary className="min-h-11 cursor-pointer py-3"><bdi dir="ltr">{row.phone}</bdi></summary>{row.template&&<CampaignMediaPreview template={row.template} policy={mediaPolicy}/>}<p dir="auto" className="whitespace-pre-wrap break-words">{row.template?.text}</p></details>)}</section>
        {groups.size>0&&<section aria-label={tr("Assignments by sending number","שיוכים לפי מספר שולח","Αναθέσεις ανά αριθμό αποστολής")} className="rounded-lg border p-3 space-y-2"><h3 className="font-semibold">{tr("Assignments by sending number","שיוכים לפי מספר שולח","Αναθέσεις ανά αριθμό αποστολής")}</h3><div role="region" tabIndex={0} aria-label={tr("Sender assignments table","טבלת שיוכים למספרים","Πίνακας αναθέσεων αριθμών")} className="min-w-0 max-w-full overflow-x-auto"><table className="w-full min-w-[22rem] text-sm text-start [&_td]:px-2 [&_th]:px-2 [&_td]:py-2 [&_th]:py-2"><thead><tr><th scope="col">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col">{tr("Language","שפה","Γλώσσα")}</th><th scope="col">{tr("Recipients","נמענים","Παραλήπτες")}</th></tr></thead><tbody>{Array.from(groups).flatMap(([sender,languages])=>Array.from(languages).map(([language,count])=><tr key={JSON.stringify([sender,language])} className="border-t"><td><bdi>{sender}</bdi></td><td><bdi>{language}</bdi></td><td>{count}</td></tr>))}</tbody></table></div></section>}
        <p className="text-sm text-muted-foreground">{tr("Outreach category is reported by the preview; category alone does not determine capacity use.","סוג הפנייה מדווח בתצוגה המקדימה; הסוג לבדו אינו קובע את ניצול הקיבולת.","Η κατηγορία επαφής εμφανίζεται στην προεπισκόπηση· από μόνη της δεν καθορίζει τη χρήση χωρητικότητας.")}</p>
        <div role="region" tabIndex={0} aria-label={tr("Recipient assignments","שיוכי נמענים","Αναθέσεις παραληπτών")} className="max-w-full overflow-x-auto focus-visible:outline"><table className="w-full min-w-[78rem] text-start text-sm [&_td]:px-2 [&_th]:px-2 [&_td]:py-2"><thead><tr><th scope="col">{tr("Recipient","נמען","Παραλήπτης")}</th><th scope="col">{labels.timezone}</th><th scope="col">{labels.readiness}</th><th scope="col">{tr("Sending number ID","מזהה מספר שולח","Αναγνωριστικό αριθμού")}</th><th scope="col">{tr("Language","שפה","Γλώσσα")}</th><th scope="col">{tr("Outreach category","סוג פנייה","Κατηγορία επαφής")}</th><th scope="col">{tr("Exclusion reason","סיבת החרגה","Αιτία εξαίρεσης")}</th><th scope="col">{tr("Reported blockers","חסמים שדווחו","Αναφερόμενα εμπόδια")}</th><th scope="col">{tr("Previous sender","שולח קודם","Προηγούμενος αποστολέας")}</th><th scope="col">{tr("Reported cap constraints","מגבלות מכסה שדווחו","Αναφερόμενα όρια")}</th></tr></thead><tbody>{snapshot.assignments.map(row=><tr key={row.phone} className="border-t"><td><bdi dir="ltr">{row.phone}</bdi></td><td><bdi dir="ltr">{row.timezone ?? labels.unknown}</bdi></td><td>{row.sendBlockers?.map(item=>planningReason(item,i18n.language)).join(", ") || labels.none}</td><td>{"instanceId" in row?row.instanceId:"—"}</td><td>{"language" in row?row.language:"—"}</td><td>{"instanceId" in row?outreachLabel(row.outreachCategory,locale ?? "en"):"—"}</td><td>{"excluded" in row?planningReason(row.excluded,i18n.language):"—"}</td><td>{"excluded" in row?<PlanningBlockers blockers={row.blockers}/>:"—"}</td><td><PlanningStickiness row={row}/></td><td>{"excluded" in row?<PlanningCapBlocks blocks={row.capBlocks}/>:"—"}</td></tr>)}</tbody></table></div>
        {!snapshot.assignments.length&&<p>{tr("No recipients in this snapshot.", "אין נמענים בתמונת מצב זו.", "Δεν υπάρχουν παραλήπτες σε αυτό το στιγμιότυπο.")}</p>}
  </>;
}

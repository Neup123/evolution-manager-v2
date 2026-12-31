import type { CampaignStats } from "@/lib/queries/campaigns";

type BreakdownRow = CampaignStats["bySender"][number];
type Props = {
  bySender: BreakdownRow[];
  byLanguage: BreakdownRow[];
  instances: { id: string; name: string }[];
  language: string;
};
const metrics = [
  ["recipients", "Recipients", "נמענים", "Παραλήπτες"],
  ["sent", "Sent", "נשלחו", "Στάλθηκαν"],
  ["replied", "Replied", "השיבו", "Απάντησαν"],
  ["failed", "Failed", "נכשלו", "Απέτυχαν"],
  ["optedOut", "Opted out", "הוסרו", "Εξαιρέθηκαν"],
  ["successes", "Successful", "הצלחות", "Επιτυχίες"],
] as const;

export function StatisticsBreakdown({bySender,byLanguage,instances,language}:Props) {
  const locale=language.toLowerCase().split("-")[0];
  const tr=(en:string,he:string,el:string)=>locale==="he"?he:locale==="el"?el:en;
  const displayName=(code:string)=>{
    try { return new Intl.DisplayNames([language],{type:"language"}).of(code)||code; }
    catch { return code; }
  };
  const sections=[
    {key:"sender",title:tr("By sending number","לפי מספר שולח","Ανά αριθμό αποστολής"),heading:tr("Number","מספר","Αριθμός"),rows:bySender,
      label:(row:BreakdownRow)=>row.label?.trim()?(instances.find(instance=>instance.id===row.label)?.name||row.label):tr("Unassigned","לא משויך","Χωρίς ανάθεση")},
    {key:"language",title:tr("By language","לפי שפה","Ανά γλώσσα"),heading:tr("Language","שפה","Γλώσσα"),rows:byLanguage,
      label:(row:BreakdownRow)=>displayName(row.label)},
  ];
  return <>{sections.map(section=><section key={section.key} aria-label={section.title} className="min-w-0 space-y-2">
    <h2 className="font-medium">{section.title}</h2>
    {section.rows.length===0?<p className="text-sm text-muted-foreground">{tr("No results yet.","אין תוצאות עדיין.","Δεν υπάρχουν αποτελέσματα ακόμη.")}</p>:<>
      <div className="grid min-w-0 gap-2 lg:grid-cols-2 xl:hidden">
        {section.rows.map(row=><article key={row.label} className="min-w-0 rounded-lg border p-3">
          <h3 className="break-words font-medium" dir="auto">{section.label(row)}</h3>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {metrics.map(([key,en,he,el])=><div key={key} className="min-w-0">
              <dt className="break-words text-xs text-muted-foreground">{tr(en,he,el)}</dt>
              <dd className="font-medium tabular-nums">{new Intl.NumberFormat(language).format(row.totals[key])}</dd>
            </div>)}
          </dl>
        </article>)}
      </div>
      <div className="hidden min-w-0 overflow-x-auto xl:block"><table className="w-full min-w-[48rem] table-fixed text-start text-sm">
        <thead><tr><th scope="col" className="w-1/4 px-3 py-2 text-start">{section.heading}</th>
          {metrics.map(([key,en,he,el])=><th key={key} scope="col" className="px-2 py-2 text-end align-bottom">{tr(en,he,el)}</th>)}
        </tr></thead>
        <tbody>{section.rows.map(row=><tr key={row.label} className="border-t">
          <th scope="row" className="break-words px-3 py-2 text-start font-medium" dir="auto">{section.label(row)}</th>
          {metrics.map(([key])=><td key={key} className="px-2 py-2 text-end tabular-nums">{new Intl.NumberFormat(language).format(row.totals[key])}</td>)}
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>)}</>;
}

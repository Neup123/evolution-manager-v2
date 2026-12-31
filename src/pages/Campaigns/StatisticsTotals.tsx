import type { Totals } from "@/lib/queries/campaigns";

const metrics = [
  ["recipients", "Recipients", "נמענים", "Παραλήπτες"],
  ["sent", "Sent", "נשלחו", "Στάλθηκαν"],
  ["failed", "Failed", "נכשלו", "Απέτυχαν"],
  ["replied", "Replied", "השיבו", "Απάντησαν"],
  ["optedOut", "Opted out", "הוסרו", "Εξαιρέθηκαν"],
  ["successes", "Successful", "הצלחות", "Επιτυχίες"],
] as const;

export function campaignPercentFormatter(language:string,minimumFractionDigits=0) {
  return new Intl.NumberFormat(language,{style:"percent",minimumFractionDigits,maximumFractionDigits:1});
}

export function StatisticsTotals({totals,language}:{totals:Totals;language:string}) {
  const locale=language.split("-")[0];
  const tr = (en:string,he:string,el:string) => locale==="he" ? he : locale==="el" ? el : en;
  const format=new Intl.NumberFormat(language);
  const percent=campaignPercentFormatter(language,1);
  return <dl aria-label={tr("Campaign totals","סיכום קמפיין","Σύνολα καμπάνιας")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
    {metrics.map(([key,en,he,el])=>{
      const value=totals[key];
      const showRate=key==="replied"||key==="optedOut"||key==="successes";
      const rate=totals.recipients?value/totals.recipients:0;
      return <div key={key} className="min-w-0 rounded-lg border p-3">
        <dt className="text-sm text-muted-foreground">{tr(en,he,el)}</dt>
        <dd className="text-2xl font-semibold tabular-nums">{format.format(value)}</dd>
        {showRate&&<dd className="text-xs text-muted-foreground"><bdi>{percent.format(rate)}</bdi> {tr("of recipients","מהנמענים","των παραληπτών")}</dd>}
      </div>;
    })}
  </dl>;
}

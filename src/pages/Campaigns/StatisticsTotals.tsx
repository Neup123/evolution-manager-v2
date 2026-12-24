import type { Totals } from "@/lib/queries/campaigns";

const metrics = [
  ["recipients", "Recipients", "נמענים"],
  ["sent", "Sent", "נשלחו"],
  ["failed", "Failed", "נכשלו"],
  ["replied", "Replied", "השיבו"],
  ["optedOut", "Opted out", "הוסרו"],
  ["successes", "Successful", "הצלחות"],
] as const;

export function StatisticsTotals({totals,rtl}:{totals:Totals;rtl:boolean}) {
  const format=new Intl.NumberFormat(rtl?"he":"en");
  return <dl aria-label={rtl?"סיכום קמפיין":"Campaign totals"} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
    {metrics.map(([key,en,he])=>{
      const value=totals[key];
      const showRate=key==="replied"||key==="optedOut"||key==="successes";
      const rate=totals.recipients?100*value/totals.recipients:0;
      return <div key={key} className="min-w-0 rounded-lg border p-3">
        <dt className="text-sm text-muted-foreground">{rtl?he:en}</dt>
        <dd className="text-2xl font-semibold tabular-nums">{format.format(value)}</dd>
        {showRate&&<dd className="text-xs text-muted-foreground"><bdi>{rate.toFixed(1)}%</bdi> {rtl?"מהנמענים":"of recipients"}</dd>}
      </div>;
    })}
  </dl>;
}

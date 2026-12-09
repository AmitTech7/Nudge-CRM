import Link from "next/link";
import { Workflow } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/currencies";
import type { PipelineStage } from "../queries";
import { getWords } from "@/features/organizations/queries";

/**
 * Open deals per stage, right now. One series (deal count) → one hue, bar length = count,
 * value written next to it. Bars start at the same baseline; the stage name is the label.
 */
export async function PipelineCard({ stages, currency, mine }: { stages: PipelineStage[]; currency: string; mine: boolean }) {
  const w = await getWords();
  const max = Math.max(1, ...stages.map((s) => s.deals));
  const totalDeals = stages.reduce((n, s) => n + s.deals, 0);
  const totalValue = stages.reduce((n, s) => n + s.value, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline by stage</CardTitle>
        <CardDescription>
          {totalDeals
            ? `${totalDeals} open ${totalDeals === 1 ? w.deal.oneLower : w.deal.manyLower} worth ${formatMoney(totalValue, currency)}${mine ? " (yours)" : ""}, right now.`
            : `No open ${w.deal.manyLower}${mine ? " of yours" : ""} right now.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {stages.length === 0 ? (
          <div className="grid justify-items-start gap-3 text-sm text-muted-foreground">
            <p className="flex items-center gap-2">
              <Workflow className="size-4" aria-hidden /> Your pipeline has no open stages yet.
            </p>
            <Link href="/settings" className={buttonVariants({ variant: "outline" })}>
              Set up stages
            </Link>
          </div>
        ) : (
          <>
            <ul className="grid gap-3" aria-label={`Open ${w.deal.manyLower} per stage`}>
              {stages.map((s) => {
                const pct = (s.deals / max) * 100;
                return (
                  <li key={s.id}>
                    <Link
                      href="/deals"
                      title={`${s.name}: ${s.deals} ${s.deals === 1 ? w.deal.oneLower : w.deal.manyLower}, ${formatMoney(s.value, currency)}`}
                      className="group grid gap-1 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate font-medium group-hover:text-primary">{s.name}</span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">
                          {s.deals} · {formatMoney(s.value, currency, { compact: s.value >= 100_000 })}
                        </span>
                      </span>
                      <span className="block h-2.5 w-full rounded-full bg-muted" aria-hidden>
                        {s.deals > 0 ? (
                          <span
                            className="block h-full w-(--bar) min-w-1.5 rounded-full bg-primary transition-[width] group-hover:bg-primary/85"
                            style={{ "--bar": `${pct}%` } as React.CSSProperties}
                          />
                        ) : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {/* Same numbers as a table for screen readers. */}
            <table className="sr-only">
              <caption>Open {w.deal.manyLower} per stage</caption>
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col">{w.deal.many}</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody>
                {stages.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.name}</th>
                    <td>{s.deals}</td>
                    <td>{formatMoney(s.value, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  );
}

import Link from "next/link";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/currencies";
import { cn } from "@/lib/utils";
import type { DashboardSummary } from "../queries";
import { getWords } from "@/features/organizations/queries";

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Received (in the period), outstanding and overdue (right now), and the most overdue deals. */
export async function MoneyCard({
  money,
  currency,
  today,
  periodLabel,
}: {
  money: DashboardSummary["money"];
  currency: string;
  today: string;
  periodLabel: string;
}) {
  const w = await getWords();
  const fmt = (n: number) => formatMoney(n, currency);
  const onDeals = (n: number) => `on ${n} ${n === 1 ? w.deal.oneLower : w.deal.manyLower}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Money</CardTitle>
        <CardDescription>Payments recorded on {w.deal.manyLower}, and what {w.contact.manyLower} still owe.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <dl className="grid gap-3 sm:grid-cols-3">
          <Figure label={`Received · ${periodLabel.toLowerCase()}`} value={fmt(money.received)} note={`${money.payments} ${money.payments === 1 ? "payment" : "payments"}`} />
          <Figure
            label="Outstanding · now"
            value={fmt(money.outstanding)}
            note={money.outstandingDeals ? onDeals(money.outstandingDeals) : "Nothing owed"}
          />
          <Figure
            label="Overdue · now"
            value={fmt(money.overdue)}
            note={money.overdueDeals ? onDeals(money.overdueDeals) : "Nothing overdue"}
            alert={money.overdue > 0}
          />
        </dl>

        {money.overdueList.length ? (
          <div className="grid gap-2">
            <p className="text-sm font-medium">Most overdue</p>
            <ul className="divide-y rounded-lg border">
              {money.overdueList.map((d) => {
                const late = daysBetween(d.dueOn, today);
                return (
                  <li key={d.id}>
                    <Link href={`/deals/${d.id}`} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/50">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{d.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{d.contact ?? `No ${w.contact.oneLower}`}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-medium tabular-nums">{fmt(d.balance)}</span>
                        <span className="block text-xs text-destructive">
                          {late} {late === 1 ? "day" : "days"} late
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleCheck className="size-4 text-green-600 dark:text-green-400" aria-hidden /> No overdue balances. Set a balance-due date on {w.deal.aOne} to track it here.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Figure({ label, value, note, alert = false }: { label: string; value: string; note: string; alert?: boolean }) {
  return (
    <div className={cn("grid gap-1 rounded-lg border p-3", alert && "border-destructive/40 bg-destructive/5")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-xl font-semibold tabular-nums", alert && "text-destructive")}>{value}</dd>
      <dd className={cn("flex items-center gap-1 text-xs", alert ? "text-destructive" : "text-muted-foreground")}>
        {alert ? <TriangleAlert className="size-3.5" aria-hidden /> : null}
        {note}
      </dd>
    </div>
  );
}

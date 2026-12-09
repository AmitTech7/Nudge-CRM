import { Wallet } from "lucide-react";
import { getWords } from "@/features/organizations/queries";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { SectionHeader } from "@/components/shared/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getAcceptedQuote } from "@/features/quotes/queries";
import { quoteNumber } from "@/features/quotes/schemas";
import { formatMoney } from "@/lib/currencies";
import { formatDay } from "@/lib/dates";
import type { Permissions } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { listPaymentsForDeal, totalPaidOnDeal, type PaymentRow } from "../queries";
import { paymentMethodLabel, paymentSummary } from "../schemas";
import { AddPaymentButton, BalanceDueButton, PaymentActions } from "./payment-actions";
import { PaymentStatusBadge } from "./payment-status-badge";

/**
 * "Payments" block on a deal page: Quoted · Paid · Balance · Due by, then the payments (`?paymentsPage=`).
 * The amount owed is the accepted quote's total, or the deal value when no quote is accepted.
 */
export async function PaymentsSection({
  deal,
  currency,
  today,
  permissions,
  pathname,
  page,
  params = {},
}: {
  deal: { id: string; value: number | null; balance_due_on: string | null };
  currency: string;
  today: string;
  permissions: Permissions;
  pathname: string;
  page: number;
  params?: Record<string, string | undefined>;
}) {
  const [payments, paid, accepted, w] = await Promise.all([
    listPaymentsForDeal(deal.id, page),
    totalPaidOnDeal(deal.id),
    getAcceptedQuote(deal.id),
    getWords(),
  ]);
  const owed = accepted ? Number(accepted.total) : deal.value == null ? null : Number(deal.value);
  const { balance, status, overdue } = paymentSummary({ owed, paid, dueOn: deal.balance_due_on, today });
  const money = (n: number) => formatMoney(n, currency);
  const add = (label: string, variant?: "outline") =>
    permissions.canCreate ? (
      <AddPaymentButton dealId={deal.id} currency={currency} today={today} balance={balance} label={label} variant={variant} />
    ) : undefined;

  const columns: Column<PaymentRow>[] = [
    {
      id: "date",
      header: "Received",
      className: "whitespace-nowrap",
      cell: (p) => formatDay(p.paid_on, { short: true }),
    },
    {
      id: "method",
      header: "Paid by",
      cell: (p) => (
        <div className="min-w-0 text-sm">
          <p>{paymentMethodLabel(p.method)}</p>
          {p.reference ? <p className="truncate text-xs text-muted-foreground">Ref: {p.reference}</p> : null}
        </div>
      ),
    },
    {
      id: "note",
      header: "Note",
      hideBelow: "md",
      className: "max-w-64",
      cell: (p) => <span className="line-clamp-2 whitespace-normal text-muted-foreground">{p.note || "—"}</span>,
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => <span className="font-medium tabular-nums">{money(p.amount)}</span>,
    },
  ];

  return (
    <PendingRegion>
      <section className="space-y-4" aria-labelledby="payments-section">
        <SectionHeader id="payments-section" title="Payments" action={payments.total ? add("Record payment", "outline") : undefined} />
        <PendingContent fallback={<PaymentsSkeleton />}>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
            <Tile label="Quoted" hint={accepted ? `Accepted ${quoteNumber(accepted.number)}` : owed == null ? "No quote accepted yet" : `${w.deal.one} value`}>
              {owed == null ? <span className="text-muted-foreground">—</span> : money(owed)}
            </Tile>
            <Tile label="Paid">{money(paid)}</Tile>
            <Tile label="Balance" hint={<PaymentStatusBadge status={status} overdue={overdue} />}>
              {balance == null ? <span className="text-muted-foreground">—</span> : money(balance)}
            </Tile>
            <Tile
              label="Due by"
              hint={permissions.canEdit ? <BalanceDueButton dealId={deal.id} dueOn={deal.balance_due_on} /> : null}
            >
              {deal.balance_due_on ? (
                <span className={cn(overdue && "text-destructive")}>{formatDay(deal.balance_due_on, { short: true })}</span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </Tile>
          </dl>
          <div className="mt-4">
            <DataTable
              caption="Payments"
              columns={columns}
              rows={payments.rows}
              rowKey={(p) => p.id}
              actions={(p) => <PaymentActions payment={p} dealId={deal.id} currency={currency} permissions={permissions} />}
              pagination={{ pathname, params, page: payments.page, total: payments.total, pageParam: "paymentsPage", noun: "payments" }}
              empty={
                <EmptyState
                  icon={Wallet}
                  title="No payments yet"
                  description="Record token amounts and instalments as they come in. The balance updates for you."
                  action={add("Record a payment")}
                />
              }
            />
          </div>
        </PendingContent>
      </section>
    </PendingRegion>
  );
}

function Tile({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1 bg-card p-4">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{children}</dd>
      {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}

function PaymentsSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="grid gap-2 bg-card p-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-6 w-24" />
          </div>
        ))}
      </div>
      <TableSkeleton rows={2} columns={4} />
    </div>
  );
}

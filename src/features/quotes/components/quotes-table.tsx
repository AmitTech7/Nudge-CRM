import Link from "next/link";
import { getWords } from "@/features/organizations/queries";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { PaginationProps } from "@/components/shared/pagination";
import { formatMoney } from "@/lib/currencies";
import { formatDay } from "@/lib/dates";
import type { Permissions } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { QuoteListRow, QuoteRow } from "../queries";
import { displayStatus, quoteNumber } from "../schemas";
import { QuoteActions } from "./quote-actions";
import { QuoteStatusBadge } from "./quote-status-badge";

type Row = QuoteRow & { deal?: QuoteListRow["deal"]; paid?: QuoteListRow["paid"] };

/**
 * Quotes on a deal page, or (with `showDeal`) the workspace list on /quotes,
 * where accepted quotes also show what's been paid.
 */
export async function QuotesTable({
  rows,
  currency,
  today,
  permissions,
  pagination,
  empty,
  showDeal = false,
}: {
  rows: Row[];
  currency: string;
  today: string;
  permissions: Permissions;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
  showDeal?: boolean;
}) {
  const w = await getWords();
  const money = (n: number) => formatMoney(n, currency);
  const columns: Column<Row>[] = [
    {
      id: "quote",
      header: "Quote",
      className: "min-w-44",
      cell: (q) => (
        <div className="min-w-0">
          <p className="font-medium whitespace-normal">
            <span className="text-muted-foreground tabular-nums">{quoteNumber(q.number)}</span> · {q.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {q.items.length} item{q.items.length === 1 ? "" : "s"}
            {q.valid_until ? ` · valid until ${formatDay(q.valid_until, { short: true })}` : ""}
          </p>
        </div>
      ),
    },
    ...(showDeal
      ? [
          {
            id: "deal",
            header: w.deal.one,
            hideBelow: "md",
            cell: (q: Row) => {
              const deal = q.deal;
              return deal ? (
                <div className="grid text-sm">
                  <Link href={`/deals/${deal.id}`} className="truncate hover:text-primary hover:underline">
                    {deal.title}
                  </Link>
                  {deal.contact ? <span className="truncate text-muted-foreground">{deal.contact.full_name}</span> : null}
                </div>
              ) : null;
            },
          } satisfies Column<Row>,
        ]
      : []),
    {
      id: "total",
      header: "Total",
      align: "right",
      className: "whitespace-nowrap",
      cell: (q) => <span className="font-medium tabular-nums">{money(q.total)}</span>,
    },
    ...(showDeal
      ? [
          {
            id: "paid",
            header: "Paid",
            align: "right",
            hideBelow: "lg",
            className: "whitespace-nowrap",
            cell: (q: Row) => {
              const paid = q.paid;
              if (paid == null) return <span className="text-muted-foreground">—</span>;
              const due = Math.max(0, q.total - paid);
              return (
                <div className="text-sm tabular-nums">
                  <div>{money(paid)}</div>
                  <div className={cn("text-xs", due ? "text-muted-foreground" : "text-emerald-700 dark:text-emerald-300")}>
                    {due ? `${money(due)} due` : "Paid in full"}
                  </div>
                </div>
              );
            },
          } satisfies Column<Row>,
        ]
      : []),
    {
      id: "status",
      header: "Status",
      cell: (q) => <QuoteStatusBadge status={displayStatus(q, today)} />,
    },
  ];

  return (
    <DataTable
      caption="Quotes"
      columns={columns}
      rows={rows}
      rowKey={(q) => q.id}
      actions={(q) => <QuoteActions quote={q} currency={currency} permissions={permissions} />}
      pagination={pagination}
      empty={empty}
    />
  );
}

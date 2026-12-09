import { FileText } from "lucide-react";
import { getWords } from "@/features/organizations/queries";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { SectionHeader } from "@/components/shared/section-header";
import type { Permissions } from "@/lib/permissions";
import { listQuotesForDeal } from "../queries";
import { AddQuoteButton } from "./quote-actions";
import { QuotesTable } from "./quotes-table";

/** "Quotes" block on a deal page (`?quotesPage=`, 10 per page). */
export async function QuotesSection({
  deal,
  currency,
  today,
  permissions,
  pathname,
  page,
  params = {},
}: {
  deal: { id: string; title: string };
  currency: string;
  today: string;
  permissions: Permissions;
  pathname: string;
  page: number;
  /** Other URL params to keep when paging. */
  params?: Record<string, string | undefined>;
}) {
  const [quotes, w] = await Promise.all([listQuotesForDeal(deal.id, page), getWords()]);
  const add = (label: string, variant?: "outline") =>
    permissions.canCreate ? (
      <AddQuoteButton dealId={deal.id} currency={currency} defaultTitle={deal.title.slice(0, 160)} label={label} variant={variant} />
    ) : undefined;

  return (
    <PendingRegion>
      <section className="space-y-4" aria-labelledby="quotes-section">
        <SectionHeader id="quotes-section" title="Quotes" action={quotes.total ? add("New quote", "outline") : undefined} />
        <PendingContent fallback={<TableSkeleton rows={2} columns={4} />}>
          <QuotesTable
            rows={quotes.rows}
            currency={currency}
            today={today}
            permissions={permissions}
            pagination={{ pathname, params, page: quotes.page, total: quotes.total, pageParam: "quotesPage", noun: "quotes" }}
            empty={
              <EmptyState
                icon={FileText}
                title="No quotes yet"
                description={`Put together a priced quote for this ${w.contact.oneLower}. When they accept it, the ${w.deal.oneLower} value updates.`}
                action={add("Create a quote")}
              />
            }
          />
        </PendingContent>
      </section>
    </PendingRegion>
  );
}

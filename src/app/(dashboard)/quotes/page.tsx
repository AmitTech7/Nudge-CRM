import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { FileText, SearchX } from "lucide-react";

import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListSkeleton } from "@/components/shared/list-skeleton";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { PendingLink } from "@/components/shared/pending/pending-link";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { buttonVariants } from "@/components/ui/button";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { QuotesTable } from "@/features/quotes/components/quotes-table";
import { listQuotes } from "@/features/quotes/queries";
import { parseQuoteTab, quoteTabs, type QuoteTab } from "@/features/quotes/schemas";
import { parseListParams } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { getUserToday } from "@/lib/user-today";

export const metadata: Metadata = { title: "Quotes" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function QuotesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ListSkeleton title="Quotes" />}>
      <Quotes searchParams={searchParams} />
    </Suspense>
  );
}

const emptyCopy: Record<QuoteTab, string> = {
  all: "No quotes yet",
  draft: "No drafts",
  sent: "Nothing waiting on a client",
  accepted: "No accepted quotes yet",
  declined: "No declined quotes",
};

const href = (tab: string, q: string) => {
  const qs = new URLSearchParams();
  if (tab !== "all") qs.set("status", tab);
  if (q) qs.set("q", q);
  const s = qs.toString();
  return s ? `/quotes?${s}` : "/quotes";
};

async function Quotes({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const { q, page } = parseListParams(sp);
  const tab = parseQuoteTab(sp.status);
  const [{ organization, role }, today, w] = await Promise.all([requireOrganization(), getUserToday(), getWords()]);
  const quotes = await listQuotes(organization.id, { tab, q }, page);

  return (
    <PendingRegion>
      <div className="space-y-6">
        <PageHeader title="Quotes" description={`Every quote you've sent, what's been accepted and what's been paid. Create quotes from ${w.deal.aOne}.`} />
        <ListToolbar searchPlaceholder="Search by title or number" clearHref={q ? href(tab, "") : null} />
        <LinkTabs label="Quote status" tabs={quoteTabs} current={tab} href={(t) => href(t, q)} />
        <PendingContent fallback={<TableSkeleton columns={5} />}>
          <QuotesTable
            rows={quotes.rows}
            currency={organization.currency}
            today={today}
            permissions={permissionsFor(role, "quotes")}
            showDeal
            pagination={{
              pathname: "/quotes",
              params: { status: tab === "all" ? undefined : tab, q: q || undefined },
              page: quotes.page,
              total: quotes.total,
              noun: "quotes",
            }}
            empty={
              q ? (
                <EmptyState
                  icon={SearchX}
                  title="No quotes match"
                  description="Try a different title or quote number."
                  action={<PendingLink href={href(tab, "")} className={buttonVariants({ variant: "outline", size: "lg" })}>Clear search</PendingLink>}
                />
              ) : (
                <EmptyState
                  icon={FileText}
                  title={emptyCopy[tab]}
                  description={tab === "all" ? `Open ${w.deal.aOne} and choose “Create a quote”. It shows up here once saved.` : "Quotes with this status show up here."}
                  action={
                    tab === "all" ? (
                      <Link href="/deals" className={buttonVariants({ variant: "outline", size: "lg" })}>Go to {w.deal.manyLower}</Link>
                    ) : undefined
                  }
                />
              )
            }
          />
        </PendingContent>
      </div>
    </PendingRegion>
  );
}

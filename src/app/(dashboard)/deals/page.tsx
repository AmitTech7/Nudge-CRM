import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Handshake, Users, Workflow } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { buttonVariants } from "@/components/ui/button";
import { ExportButton } from "@/components/shared/export-button";
import { AddDealButton } from "@/features/deals/components/deal-actions";
import { BoardColumnsSkeleton, BoardSkeleton } from "@/features/deals/components/board-skeleton";
import { DealsBoard } from "@/features/deals/components/deals-board";
import { OwnerFilter } from "@/components/shared/owner-filter";
import { loadDealFormOptions } from "@/features/deals/options";
import { BOARD_LIMIT, listBoardDeals, parseBoardFilters } from "@/features/deals/queries";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { formatMoney } from "@/lib/currencies";
import { nextFollowUps } from "@/features/tasks/queries";
import { can, permissionsFor } from "@/lib/permissions";
import { getUserToday } from "@/lib/user-today";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getWords()).deal.many };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DealsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Deals searchParams={searchParams} />
    </Suspense>
  );
}

async function Deals({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseBoardFilters(await searchParams);
  const [{ organization, role }, today, w] = await Promise.all([requireOrganization(), getUserToday(), getWords()]);
  const pipeline = await getDefaultPipeline(organization.id);

  if (!pipeline || pipeline.stages.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title={w.deal.many} />
        <EmptyState
          icon={Workflow}
          title="Your pipeline has no stages"
          description={can(role, "update", "pipeline") ? `Add stages in Settings to start tracking ${w.deal.manyLower}.` : "Ask an admin to set up the pipeline stages in Settings."}
          action={<Link href="/settings" className={buttonVariants({ variant: "outline", size: "lg" })}>Open settings</Link>}
        />
      </div>
    );
  }

  const currency = organization.currency;
  const [deals, options, followUps] = await Promise.all([
    listBoardDeals(organization.id, pipeline.id, filters),
    loadDealFormOptions(organization.id, pipeline.stages, currency),
    nextFollowUps(organization.id),
  ]);
  const filtered = Boolean(filters.q || filters.owner);
  const openStages = new Set(pipeline.stages.filter((s) => s.kind === "open").map((s) => s.id));
  const openValue = deals.filter((d) => openStages.has(d.stage_id)).reduce((sum, d) => sum + (d.value ?? 0), 0);
  const hasContacts = options.contacts.length > 0;
  const canCreate = permissionsFor(role, "deals").canCreate;

  return (
    <PendingRegion>
      <div className="space-y-6">
        <PageHeader
          title={w.deal.many}
          description={
            deals.length
              ? `${formatMoney(openValue, currency)} in open ${w.deal.manyLower}${filtered ? " (filtered)" : ""}. Drag a card or use its menu to change its stage.`
              : "Every opportunity, from first contact to closed."
          }
          action={
            <>
              {role === "admin" && deals.length > 0 ? <ExportButton pathname="/deals" params={{ q: filters.q, owner: filters.owner }} /> : null}
              {hasContacts && canCreate ? <AddDealButton options={options} /> : null}
            </>
          }
        />

        {!hasContacts ? (
          <EmptyState
            icon={Users}
            title={`Add ${w.contact.aOne} first`}
            description={`Every ${w.deal.oneLower} belongs to ${w.contact.aOne}. Add the person you're working with, then create their ${w.deal.oneLower}.`}
            action={<Link href="/contacts" className={buttonVariants({ size: "lg" })}>Go to {w.contact.manyLower}</Link>}
          />
        ) : deals.length === 0 && !filtered ? (
          <EmptyState
            icon={Handshake}
            title={`No ${w.deal.manyLower} yet`}
            description={`Add your first ${w.deal.oneLower} to see it on the board and move it through your stages.`}
            action={canCreate ? <AddDealButton options={options} label={`Add your first ${w.deal.oneLower}`} /> : undefined}
          />
        ) : (
          <>
            <ListToolbar
              searchPlaceholder={`Search ${w.deal.manyLower}`}
              filters={<OwnerFilter options={options.owners} />}
              clearHref={filtered ? "/deals" : null}
            />
            {filtered && deals.length === 0 ? (
              <p role="status" className="text-sm text-muted-foreground">No {w.deal.manyLower} match these filters.</p>
            ) : null}
            {deals.length >= BOARD_LIMIT ? (
              <p role="status" className="text-sm text-muted-foreground">
                Showing the {BOARD_LIMIT} most recently updated {w.deal.manyLower}. Search or filter by owner to find others.
              </p>
            ) : null}
            <PendingContent fallback={<BoardColumnsSkeleton />}>
              <DealsBoard
                stages={pipeline.stages}
                deals={deals}
                currency={currency}
                owners={Object.fromEntries(options.owners.map((o) => [o.value, o.label]))}
                today={today}
                followUps={followUps}
                canMove={can(role, "update", "deals")}
                cardField={options.customFields.find((f) => f.showInList)}
              />
            </PendingContent>
          </>
        )}
      </div>
    </PendingRegion>
  );
}

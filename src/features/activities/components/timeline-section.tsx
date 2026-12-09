import { History } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import type { Option } from "@/components/shared/option-select";
import { Pagination } from "@/components/shared/pagination";
import { SectionHeader } from "@/components/shared/section-header";
import { loadOwnerOptions } from "@/features/contacts/options";
import { can } from "@/lib/permissions";
import type { Words } from "@/lib/labels";
import { getWords } from "@/features/organizations/queries";
import { listActivitiesFor } from "../queries";
import { dealFilterParam, emptyActivity, type DealFilter } from "../schemas";
import { ActivityForm } from "./activity-form";
import { Timeline, type TimelineViewer } from "./timeline";
import { TimelineDealFilter } from "./timeline-deal-filter";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TimelineSkeleton } from "@/components/shared/skeletons/timeline-skeleton";

/**
 * "Timeline" block on a contact or deal page: quick add box, the entries (newest first),
 * and the shared pagination (`?activityPage=`, 10 per page).
 * On a contact page with deals: a deal picker in the add box and All · General · <deal> filter chips.
 */
export async function TimelineSection({
  link,
  organizationId,
  viewer,
  pathname,
  page,
  params = {},
  dealOptions = [],
  dealFilter = { kind: "all" },
}: {
  link: { dealId: string } | { contactId: string };
  organizationId: string;
  viewer: TimelineViewer;
  pathname: string;
  page: number;
  /** Other URL params to keep when paging (e.g. `tasksPage`). */
  params?: Record<string, string | undefined>;
  /** The contact's deals — to tag entries with (and, on a contact page, to filter by). */
  dealOptions?: Option[];
  /** Contact page only: which entries to show (`?activityDeal=`). */
  dealFilter?: DealFilter;
}) {
  const onContact = "contactId" in link;
  const filter: DealFilter = onContact ? dealFilter : { kind: "all" };
  const [entries, owners, w] = await Promise.all([listActivitiesFor(link, page, filter), loadOwnerOptions(organizationId), getWords()]);
  const people = Object.fromEntries(owners.map((o) => [o.value, o.label]));
  const canAdd = can(viewer.role, "create", "activities");
  const filterParam = dealFilterParam(filter);
  const showFilter = onContact && dealOptions.length > 0;

  return (
    <PendingRegion>
      <section className="space-y-4" aria-labelledby="timeline-section">
        <SectionHeader id="timeline-section" title="Timeline" />
        {canAdd ? (
          onContact && dealOptions.length ? (
            // Keyed on the filter so switching chips starts the add box on that deal.
            <ActivityForm
              key={filterParam ?? "all"}
              link={link}
              dealOptions={dealOptions}
              defaultValues={emptyActivity("note", filter.kind === "deal" ? filter.dealId : "")}
            />
          ) : (
            <ActivityForm link={link} />
          )
        ) : null}
        {showFilter ? <TimelineDealFilter current={filter} dealOptions={dealOptions} pathname={pathname} params={params} /> : null}
        <PendingContent fallback={<TimelineSkeleton />}>
          {entries.total ? (
            <>
              <Timeline rows={entries.rows} viewer={viewer} people={people} showDeal={onContact} dealOptions={dealOptions} words={w} />
              <Pagination
                pathname={pathname}
                params={{ ...params, activityDeal: filterParam }}
                page={entries.page}
                total={entries.total}
                pageParam="activityPage"
                noun="entries"
              />
            </>
          ) : (
            <EmptyState icon={History} title={emptyTitle(filter, w)} description={emptyDescription(filter, onContact, w)} />
          )}
        </PendingContent>
      </section>
    </PendingRegion>
  );
}

const emptyTitle = (f: DealFilter, w: Words) =>
  f.kind === "deal" ? `Nothing logged about this ${w.deal.oneLower} yet` : f.kind === "general" ? "No general notes yet" : "No history yet";

function emptyDescription(f: DealFilter, onContact: boolean, w: Words) {
  if (f.kind === "deal") return `Add a note or log a call above and pick this ${w.deal.oneLower} — its stage moves and finished tasks show up too.`;
  if (f.kind === "general") return `Notes and calls that aren't about a specific ${w.deal.oneLower} show up here.`;
  return onContact
    ? `Add a note or log a call — ${w.deal.oneLower} moves and finished tasks show up here automatically.`
    : "Add a note or log a call — stage changes and finished tasks show up here automatically.";
}

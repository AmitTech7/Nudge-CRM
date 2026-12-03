import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarPlus, Clock, Handshake, Mail, Phone, UserRound } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { DetailRow } from "@/components/shared/detail-row";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import { TagBadges } from "@/components/shared/tag-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TimelineSection } from "@/features/activities/components/timeline-section";
import { dealFilterParam, parseDealFilter } from "@/features/activities/schemas";
import { ContactActions } from "@/features/contacts/components/contact-actions";
import { loadContactFormOptions } from "@/features/contacts/options";
import { getContact } from "@/features/contacts/queries";
import { sourceLabel } from "@/features/contacts/schemas";
import { contactToInput } from "@/features/contacts/to-input";
import { AddDealButton } from "@/features/deals/components/deal-actions";
import { DealsTable } from "@/features/deals/components/deals-table";
import { loadDealFormOptions } from "@/features/deals/options";
import { listContactDealOptions, listDealsFor } from "@/features/deals/queries";
import { requireOrganization } from "@/features/organizations/queries";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { TasksSection } from "@/features/tasks/components/tasks-section";
import { formatDay } from "@/lib/dates";
import { parsePage } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { getUserTimeZone, getUserToday } from "@/lib/user-today";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ContactPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <BackLink href="/contacts" label="All contacts" />
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <ContactDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ContactDetail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const dealsPage = parsePage(sp, "dealsPage");
  const tasksPage = parsePage(sp, "tasksPage");
  const activityPage = parsePage(sp, "activityPage");
  const dealFilter = parseDealFilter(sp);
  const activityDeal = dealFilterParam(dealFilter);
  const keep = (n: number) => (n > 1 ? String(n) : undefined);
  const [{ user, organization, role }, today, timeZone] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone()]);
  const [contact, options, pipeline] = await Promise.all([
    getContact(id),
    loadContactFormOptions(organization.id),
    getDefaultPipeline(organization.id),
  ]);
  if (!contact) notFound();
  const [deals, dealOptions, contactDeals] = await Promise.all([
    listDealsFor({ contactId: contact.id }, dealsPage),
    loadDealFormOptions(organization.id, pipeline?.stages ?? [], organization.currency),
    listContactDealOptions(contact.id),
  ]);

  const contactPermissions = permissionsFor(role, "contacts");
  const dealPermissions = permissionsFor(role, "deals");
  const canAddDeal = dealPermissions.canCreate && dealOptions.stages.length > 0;
  const addDeal = (label?: string, variant?: "outline") =>
    canAddDeal ? (
      <AddDealButton options={dealOptions} defaults={{ contactId: contact.id, companyId: contact.company_id }} label={label} variant={variant} />
    ) : undefined;

  const owner = options.owners.find((o) => o.value === contact.owner_id)?.label;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/10 text-lg font-semibold text-primary" aria-hidden>
            {contact.full_name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{contact.full_name}</h1>
            {contact.company ? (
              <Link href={`/companies/${contact.company.id}`} className="text-sm text-muted-foreground hover:text-primary hover:underline">
                {contact.company.name}
              </Link>
            ) : null}
          </div>
        </div>
        <ContactActions
          variant="buttons"
          contact={{ id: contact.id, name: contact.full_name, values: contactToInput(contact) }}
          options={options}
          permissions={contactPermissions}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <DetailRow icon={Mail} label="Email">
                {contact.email ? <a href={`mailto:${contact.email}`} className="hover:underline">{contact.email}</a> : null}
              </DetailRow>
              <DetailRow icon={Phone} label="Phone">
                {contact.phone ? <a href={`tel:${contact.phone}`} className="hover:underline">{contact.phone}</a> : null}
              </DetailRow>
              <DetailRow icon={Building2} label="Company">{contact.company?.name}</DetailRow>
              <DetailRow icon={UserRound} label="Owner">{owner}</DetailRow>
              <DetailRow icon={Clock} label="Source">{sourceLabel(contact.source)}</DetailRow>
              <DetailRow icon={CalendarPlus} label="Added">Added {formatDay(contact.created_at.slice(0, 10))}</DetailRow>
              <div>
                <dt className="mb-1 text-muted-foreground">Tags</dt>
                <dd><TagBadges tags={contact.tags} filterHref="/contacts" /></dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <section className="space-y-4" aria-labelledby="contact-deals">
            <SectionHeader id="contact-deals" title="Deals" action={deals.total ? addDeal(undefined, "outline") : undefined} />
            <DealsTable
              rows={deals.rows}
              options={dealOptions}
              permissions={dealPermissions}
              pagination={{
                pathname: `/contacts/${contact.id}`,
                params: { tasksPage: keep(tasksPage), activityPage: keep(activityPage), activityDeal },
                page: deals.page,
                total: deals.total,
                pageParam: "dealsPage",
                noun: "deals",
              }}
              empty={
                <EmptyState
                  icon={Handshake}
                  title="No deals yet"
                  description={`Track what ${contact.first_name} is looking for and move it through your stages.`}
                  action={addDeal("Add a deal")}
                />
              }
            />
          </section>

          <TasksSection
            link={{ contactId: contact.id }}
            defaults={{ contactId: contact.id }}
            scope={{ organizationId: organization.id, userId: user.id, today }}
            permissions={permissionsFor(role, "tasks")}
            pathname={`/contacts/${contact.id}`}
            page={tasksPage}
            params={{ dealsPage: keep(dealsPage), activityPage: keep(activityPage), activityDeal }}
            emptyDescription={`Plan a call, visit or follow-up with ${contact.first_name}.`}
          />

          <TimelineSection
            link={{ contactId: contact.id }}
            organizationId={organization.id}
            viewer={{ userId: user.id, role, timeZone, today }}
            pathname={`/contacts/${contact.id}`}
            page={activityPage}
            params={{ dealsPage: keep(dealsPage), tasksPage: keep(tasksPage) }}
            dealOptions={contactDeals}
            dealFilter={dealFilter}
          />
        </div>
      </div>
    </div>
  );
}

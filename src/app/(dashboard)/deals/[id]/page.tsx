import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarCheck, CalendarDays, Clock, UserRound, UsersRound } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { DetailRow } from "@/components/shared/detail-row";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DealActions } from "@/features/deals/components/deal-actions";
import { DealStageMenu } from "@/features/deals/components/deal-stage-menu";
import { loadDealFormOptions } from "@/features/deals/options";
import { getDeal, listContactDealOptions } from "@/features/deals/queries";
import { dealToInput } from "@/features/deals/to-input";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { StageBadge } from "@/features/pipelines/components/stage-badge";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { formatMoney } from "@/lib/currencies";
import { TimelineSection } from "@/features/activities/components/timeline-section";
import { BookingsSection } from "@/features/bookings/components/bookings-section";
import { TasksSection } from "@/features/tasks/components/tasks-section";
import { PaymentsSection } from "@/features/payments/components/payments-section";
import { QuotesSection } from "@/features/quotes/components/quotes-section";
import { DocumentsSection } from "@/features/documents/components/documents-section";
import { MessageButton } from "@/features/templates/components/message-button";
import { loadMessageContext } from "@/features/templates/message-context";
import { listAllTemplates } from "@/features/templates/queries";
import { formatDay } from "@/lib/dates";
import { parsePage } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { getUserTimeZone, getUserToday } from "@/lib/user-today";
import { cn } from "@/lib/utils";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { DetailsSkeleton } from "@/components/shared/skeletons/details-skeleton";
import { CustomFieldValues } from "@/features/custom-fields/components/custom-value";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DealPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<BackLink href="/deals" label="Back" />}>
        <DealsBackLink />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <DealDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DealDetail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [{ user, organization, role }, today, timeZone, w] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone(), getWords()]);
  // Each section pages on its own (?tasksPage=, ?quotesPage= …) and keeps the others' pages.
  const pageParams = ["tasksPage", "bookingsPage", "quotesPage", "paymentsPage", "documentsPage", "activityPage"] as const;
  type PageParam = (typeof pageParams)[number];
  const pages = Object.fromEntries(pageParams.map((p) => [p, parsePage(sp, p)])) as Record<PageParam, number>;
  const otherPages = (self: PageParam) =>
    Object.fromEntries(pageParams.filter((p) => p !== self && pages[p] > 1).map((p) => [p, String(pages[p])]));
  const [deal, pipeline] = await Promise.all([getDeal(id), getDefaultPipeline(organization.id)]);
  if (!deal) notFound();

  const stages = pipeline?.stages ?? [];
  const [options, siblingDeals, messageContext, templates] = await Promise.all([
    loadDealFormOptions(organization.id, stages, organization.currency),
    // The contact's deals, so an entry can be moved to another of their deals (edit drawer).
    listContactDealOptions(deal.contact_id),
    loadMessageContext({
      contactId: deal.contact_id,
      senderName: user.fullName,
      businessName: organization.name,
      currency: organization.currency,
      countryCode: organization.whatsappCountryCode,
      timeZone,
    }),
    listAllTemplates(organization.id),
  ]);
  const owner = options.owners.find((o) => o.value === deal.owner_id)?.label;
  const permissions = permissionsFor(role, "deals");
  const overdue = Boolean(
    deal.stage?.kind === "open" && deal.expected_close_date && deal.expected_close_date < today
  );

  return (
    <PendingRegion>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{deal.title}</h1>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {deal.stage ? <StageBadge name={deal.stage.name} color={deal.stage.color} /> : null}
              <span className="font-semibold tabular-nums">
                {deal.value == null ? <span className="font-normal text-muted-foreground">No value yet</span> : formatMoney(deal.value, organization.currency)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {messageContext ? (
              <MessageButton context={messageContext} templates={templates} link={{ dealId: deal.id }} dealId={deal.id} />
            ) : null}
            {stages.length && permissions.canEdit ? (
              <DealStageMenu dealId={deal.id} dealTitle={deal.title} currentStageId={deal.stage_id} stages={stages} />
            ) : null}
            <DealActions
              variant="buttons"
              deal={{ id: deal.id, title: deal.title, values: dealToInput(deal, options.customFields) }}
              options={options}
              permissions={permissions}
            />
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <PendingContent fallback={<DetailsSkeleton />}>
              <CardContent>
                <dl className="grid gap-3 text-sm">
                  <DetailRow icon={UserRound} label={w.contact.one}>
                    {deal.contact ? (
                      <Link href={`/contacts/${deal.contact.id}`} className="hover:text-primary hover:underline">{deal.contact.full_name}</Link>
                    ) : null}
                  </DetailRow>
                  <DetailRow icon={Building2} label={w.company.one}>
                    {deal.company ? (
                      <Link href={`/companies/${deal.company.id}`} className="hover:text-primary hover:underline">{deal.company.name}</Link>
                    ) : null}
                  </DetailRow>
                  <DetailRow icon={UsersRound} label="Owner">{owner}</DetailRow>
                  <DetailRow icon={CalendarDays} label="Expected close date">
                    {deal.expected_close_date ? (
                      <span className={cn(overdue && "font-medium text-destructive")}>
                        Expected to close {formatDay(deal.expected_close_date)}
                        {overdue ? " (overdue)" : ""}
                      </span>
                    ) : null}
                  </DetailRow>
                  {deal.closed_at ? (
                    <DetailRow icon={CalendarCheck} label="Closed">
                      Closed {formatDay(deal.closed_at.slice(0, 10))}
                    </DetailRow>
                  ) : null}
                  <DetailRow icon={Clock} label="Added">Added {formatDay(deal.created_at.slice(0, 10))}</DetailRow>
                </dl>
                <div className="mt-4">
                  <CustomFieldValues fields={options.customFields} data={deal.custom_data} currency={organization.currency} />
                </div>
              </CardContent>
            </PendingContent>
          </Card>

          <div className="space-y-6 lg:col-span-2">
            <TasksSection
              link={{ dealId: deal.id }}
              defaults={{ dealId: deal.id, contactId: deal.contact?.id ?? "" }}
              scope={{ organizationId: organization.id, userId: user.id, today }}
              permissions={permissionsFor(role, "tasks")}
              pathname={`/deals/${deal.id}`}
              page={pages.tasksPage}
              params={otherPages("tasksPage")}
              emptyDescription={`Plan the next call or visit so this ${w.deal.oneLower} keeps moving.`}
            />

            <BookingsSection
              link={{ dealId: deal.id }}
              defaults={{ dealId: deal.id, contactId: deal.contact_id, title: `Site visit: ${deal.title}`.slice(0, 160) }}
              scope={{ organizationId: organization.id, userId: user.id, today, timeZone }}
              permissions={permissionsFor(role, "bookings")}
              pathname={`/deals/${deal.id}`}
              page={pages.bookingsPage}
              params={otherPages("bookingsPage")}
              emptyDescription={`Book a site visit or meeting for this ${w.deal.oneLower}.`}
            />

            <QuotesSection
              deal={deal}
              currency={organization.currency}
              today={today}
              permissions={permissionsFor(role, "quotes")}
              pathname={`/deals/${deal.id}`}
              page={pages.quotesPage}
              params={otherPages("quotesPage")}
            />

            <PaymentsSection
              deal={deal}
              currency={organization.currency}
              today={today}
              permissions={permissionsFor(role, "payments")}
              pathname={`/deals/${deal.id}`}
              page={pages.paymentsPage}
              params={otherPages("paymentsPage")}
            />

            <DocumentsSection
              link={{ dealId: deal.id }}
              viewer={{ userId: user.id, role, organizationId: organization.id, timeZone }}
              pathname={`/deals/${deal.id}`}
              page={pages.documentsPage}
              params={otherPages("documentsPage")}
            />

            <Card>
              <CardHeader>
                <CardTitle>About this {w.deal.oneLower}</CardTitle>
                <CardDescription>What the {w.contact.oneLower} is looking for. Edit the {w.deal.oneLower} to change it.</CardDescription>
              </CardHeader>
              <PendingContent fallback={<DetailsSkeleton rows={2} />}>
                <CardContent className="text-sm whitespace-pre-wrap">
                  {deal.notes || <span className="text-muted-foreground">Nothing yet. Use Edit to add what the {w.contact.oneLower} is looking for.</span>}
                </CardContent>
              </PendingContent>
            </Card>

            <TimelineSection
              link={{ dealId: deal.id }}
              organizationId={organization.id}
              viewer={{ userId: user.id, role, timeZone, today, currency: organization.currency }}
              pathname={`/deals/${deal.id}`}
              page={pages.activityPage}
              params={otherPages("activityPage")}
              dealOptions={siblingDeals}
            />
          </div>
        </div>
      </div>
    </PendingRegion>
  );
}

async function DealsBackLink() {
  const w = await getWords();
  return <BackLink href="/deals" label={`${w.deal.many} board`} />;
}

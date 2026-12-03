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
import { requireOrganization } from "@/features/organizations/queries";
import { StageBadge } from "@/features/pipelines/components/stage-badge";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { formatMoney } from "@/lib/currencies";
import { TimelineSection } from "@/features/activities/components/timeline-section";
import { TasksSection } from "@/features/tasks/components/tasks-section";
import { formatDay } from "@/lib/dates";
import { parsePage } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { getUserTimeZone, getUserToday } from "@/lib/user-today";
import { cn } from "@/lib/utils";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DealPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <BackLink href="/deals" label="Deals board" />
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <DealDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DealDetail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [{ user, organization, role }, today, timeZone] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone()]);
  const tasksPage = parsePage(sp, "tasksPage");
  const activityPage = parsePage(sp, "activityPage");
  const keep = (n: number) => (n > 1 ? String(n) : undefined);
  const [deal, pipeline] = await Promise.all([getDeal(id), getDefaultPipeline(organization.id)]);
  if (!deal) notFound();

  const stages = pipeline?.stages ?? [];
  const [options, siblingDeals] = await Promise.all([
    loadDealFormOptions(organization.id, stages, organization.currency),
    // The contact's deals, so an entry can be moved to another of their deals (edit drawer).
    listContactDealOptions(deal.contact_id),
  ]);
  const owner = options.owners.find((o) => o.value === deal.owner_id)?.label;
  const permissions = permissionsFor(role, "deals");
  const overdue = Boolean(
    deal.stage?.kind === "open" && deal.expected_close_date && deal.expected_close_date < today
  );

  return (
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
          {stages.length && permissions.canEdit ? (
            <DealStageMenu dealId={deal.id} dealTitle={deal.title} currentStageId={deal.stage_id} stages={stages} />
          ) : null}
          <DealActions
            variant="buttons"
            deal={{ id: deal.id, title: deal.title, values: dealToInput(deal) }}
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
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <DetailRow icon={UserRound} label="Contact">
                {deal.contact ? (
                  <Link href={`/contacts/${deal.contact.id}`} className="hover:text-primary hover:underline">{deal.contact.full_name}</Link>
                ) : null}
              </DetailRow>
              <DetailRow icon={Building2} label="Company">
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
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <TasksSection
            link={{ dealId: deal.id }}
            defaults={{ dealId: deal.id, contactId: deal.contact?.id ?? "" }}
            scope={{ organizationId: organization.id, userId: user.id, today }}
            permissions={permissionsFor(role, "tasks")}
            pathname={`/deals/${deal.id}`}
            page={tasksPage}
            params={{ activityPage: keep(activityPage) }}
            emptyDescription="Plan the next call or visit so this deal keeps moving."
          />

          <Card>
            <CardHeader>
              <CardTitle>About this deal</CardTitle>
              <CardDescription>What the client is looking for. Edit the deal to change it.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm whitespace-pre-wrap">
              {deal.notes || <span className="text-muted-foreground">Nothing yet. Use Edit to add what the client is looking for.</span>}
            </CardContent>
          </Card>

          <TimelineSection
            link={{ dealId: deal.id }}
            organizationId={organization.id}
            viewer={{ userId: user.id, role, timeZone, today }}
            pathname={`/deals/${deal.id}`}
            page={activityPage}
            params={{ tasksPage: keep(tasksPage) }}
            dealOptions={siblingDeals}
          />
        </div>
      </div>
    </div>
  );
}

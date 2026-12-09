import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Inbox, ListChecks, Rocket, Trophy, Upload, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { BookingProvider } from "@/features/bookings/components/booking-context";
import { TodayBookingsCard } from "@/features/bookings/components/today-bookings-card";
import { loadBookingFormOptions } from "@/features/bookings/options";
import { listMyBookingsToday } from "@/features/bookings/queries";
import { DashboardFilters } from "@/features/dashboard/components/dashboard-filters";
import { DashboardSummarySkeleton } from "@/features/dashboard/components/dashboard-skeleton";
import { MoneyCard } from "@/features/dashboard/components/money-card";
import { PipelineCard } from "@/features/dashboard/components/pipeline-card";
import { StatTile } from "@/features/dashboard/components/stat-tile";
import { dashboardPeriods, parseDashboardParams, periodCaption, periodRange } from "@/features/dashboard/periods";
import { getDashboardSummary } from "@/features/dashboard/queries";
import { hasContacts } from "@/features/deals/queries";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { DueTodayCard } from "@/features/tasks/components/due-today-card";
import { listMyDueTasks } from "@/features/tasks/queries";
import { formatMoney } from "@/lib/currencies";
import { permissionsFor } from "@/lib/permissions";
import { getUserTimeZone, getUserToday } from "@/lib/user-today";

export const metadata: Metadata = { title: "Dashboard" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<Skeleton className="h-14 w-72" />}>
        <Greeting />
      </Suspense>
      <Suspense fallback={<DashboardSummarySkeleton />}>
        <Overview searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <MyDay />
      </Suspense>
    </div>
  );
}

async function Greeting() {
  const { user, organization } = await requireOrganization();
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Welcome, {user.fullName.split(" ")[0]} 👋</h1>
      <p className="mt-1 text-muted-foreground">Here&apos;s how {organization.name} is doing.</p>
    </div>
  );
}

/** Numbers for the chosen period and scope. Filters + numbers refresh together. */
async function Overview({ searchParams }: { searchParams: SearchParams }) {
  const [{ organization }, today, timeZone, sp, w] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone(), searchParams, getWords()]);

  if (!(await hasContacts(organization.id))) return <GetStarted />;

  const { period, scope } = parseDashboardParams(sp);
  const range = periodRange(period, today);
  const mine = scope === "mine";
  const summary = await getDashboardSummary({ organizationId: organization.id, ...range, today, timeZone, onlyMine: mine });
  const periodLabel = dashboardPeriods.find((p) => p.value === period)?.label ?? "This month";
  const currency = organization.currency;
  const { leads, followUps, bookings, won } = summary;

  return (
    <PendingRegion>
      <section aria-label="Overview" className="grid gap-4">
        <DashboardFilters period={period} scope={scope} />
        <p className="text-xs text-muted-foreground">
          {periodLabel}: {periodCaption(range)}
          {mine ? ` · only your ${w.contact.manyLower}, ${w.deal.manyLower}, tasks and bookings` : " · whole team"}
        </p>
        <PendingContent fallback={<DashboardSummarySkeleton />}>
          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                label="New leads"
                value={leads.total.toLocaleString()}
                note={leads.fromForm ? `${leads.fromForm} from the lead form` : `${w.contact.many} added`}
                icon={Inbox}
                href="/contacts"
              />
              <StatTile
                label="Follow-ups due"
                value={followUps.due.toLocaleString()}
                note={followUps.overdue ? `${followUps.overdue} overdue` : followUps.due ? "All due today" : "You're all caught up"}
                noteTone={followUps.overdue ? "alert" : "muted"}
                icon={ListChecks}
                href={mine ? "/tasks" : "/tasks?assignee=all"}
              />
              <StatTile
                label="Bookings today"
                value={bookings.total.toLocaleString()}
                note={bookings.total ? `${bookings.done} done` : "Nothing booked today"}
                icon={CalendarDays}
                href="/calendar"
              />
              <StatTile
                label="Revenue won"
                value={formatMoney(won.value, currency, { compact: won.value >= 10_000_000 })}
                note={`${won.deals} ${won.deals === 1 ? w.deal.oneLower : w.deal.manyLower} won`}
                icon={Trophy}
                href="/deals"
              />
            </div>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <PipelineCard stages={summary.pipeline} currency={currency} mine={mine} />
              <MoneyCard money={summary.money} currency={currency} today={today} periodLabel={periodLabel} />
            </div>
          </div>
        </PendingContent>
      </section>
    </PendingRegion>
  );
}

/** The signed-in user's own tasks and bookings for today (unchanged by the filters). */
async function MyDay() {
  const [{ user, organization, role }, today, timeZone] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone()]);
  const scope = { organizationId: organization.id, userId: user.id, today };
  const [due, bookings, bookingOptions] = await Promise.all([
    listMyDueTasks(scope),
    listMyBookingsToday({ ...scope, timeZone }),
    loadBookingFormOptions(organization.id, user.id, today, timeZone),
  ]);
  return (
    <section aria-label="My day" className="grid gap-6 lg:grid-cols-2">
      <DueTodayCard rows={due.rows} total={due.total} today={today} />
      <BookingProvider options={bookingOptions} permissions={permissionsFor(role, "bookings")}>
        <TodayBookingsCard rows={bookings} timeZone={timeZone} />
      </BookingProvider>
    </section>
  );
}

/** Brand-new workspace (no contacts yet): what to do first. */
async function GetStarted() {
  const [{ role }, w] = await Promise.all([requireOrganization(), getWords()]);
  return (
    <Card>
      <CardHeader>
        <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <Rocket className="size-5" aria-hidden />
        </span>
        <CardTitle>Let&apos;s get your first {w.contact.manyLower} in</CardTitle>
        <CardDescription>Your numbers show up here once you have {w.contact.manyLower} and {w.deal.manyLower}.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Link href="/contacts" className={buttonVariants({ size: "lg" })}>
          <Users aria-hidden /> Add {w.contact.manyLower}
        </Link>
        {role === "admin" ? (
          <>
            <Link href="/contacts" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Upload aria-hidden /> Import a CSV
            </Link>
            <Link href="/settings#lead-form" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Inbox aria-hidden /> Set up the lead form
            </Link>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

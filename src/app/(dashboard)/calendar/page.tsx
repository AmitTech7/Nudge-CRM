import { Suspense } from "react";
import type { Metadata } from "next";
import { CalendarClock, History } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import type { Option } from "@/components/shared/option-select";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { PendingLink } from "@/components/shared/pending/pending-link";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { AgendaView } from "@/features/bookings/components/agenda-view";
import { AddBookingButton } from "@/features/bookings/components/booking-actions";
import { BookingProvider } from "@/features/bookings/components/booking-context";
import { BookingsTable } from "@/features/bookings/components/bookings-table";
import { AgendaSkeleton, MonthGridSkeleton, WeekGridSkeleton } from "@/features/bookings/components/calendar-grid-skeleton";
import { CalendarSkeleton } from "@/features/bookings/components/calendar-skeleton";
import { CalendarToolbar } from "@/features/bookings/components/calendar-toolbar";
import { MonthView, monthGridRange } from "@/features/bookings/components/month-view";
import { WeekView, weekRange } from "@/features/bookings/components/week-view";
import { loadBookingFormOptions } from "@/features/bookings/options";
import { listBookings, listBookingsInRange } from "@/features/bookings/queries";
import { calendarHref, parseCalendarParams, type CalendarParams } from "@/features/bookings/schemas";
import { requireOrganization } from "@/features/organizations/queries";
import { zonedParts } from "@/lib/dates";
import { parsePage } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { getUserTimeZone, getUserToday } from "@/lib/user-today";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Scope = { organizationId: string; userId: string };

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}

async function Calendar({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const [{ user, organization, role }, today, timeZone] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone()]);
  const params = parseCalendarParams(sp, today);
  const scope = { organizationId: organization.id, userId: user.id };
  const permissions = permissionsFor(role, "bookings");
  const options = await loadBookingFormOptions(organization.id, user.id, today, timeZone);
  const mine = params.assignee === "" || params.assignee === user.id;

  return (
    <BookingProvider options={options} permissions={permissions}>
      <PendingRegion>
        <div className="space-y-6">
          <PageHeader
            title="Calendar"
            description="Site visits, meetings and appointments: who's going where, and when."
            action={permissions.canCreate ? <AddBookingButton /> : null}
          />
          <CalendarToolbar params={params} today={today} people={options.owners} currentUserId={user.id} />
          <PendingContent fallback={<CalendarRefreshSkeleton view={params.view} />}>
            {params.view === "list" ? (
              <ListView
                params={params}
                scope={scope}
                page={parsePage(sp)}
                today={today}
                timeZone={timeZone}
                owners={options.owners}
                canCreate={permissions.canCreate}
              />
            ) : (
              <GridView params={params} scope={scope} today={today} timeZone={timeZone} mine={mine} />
            )}
          </PendingContent>
        </div>
      </PendingRegion>
    </BookingProvider>
  );
}

/** What the calendar shows while it loads another week / month / page. */
function CalendarRefreshSkeleton({ view }: { view: CalendarParams["view"] }) {
  if (view === "list") return <TableSkeleton columns={5} />;
  return (
    <>
      <div className="hidden md:block">{view === "month" ? <MonthGridSkeleton /> : <WeekGridSkeleton />}</div>
      <div className="md:hidden">
        <AgendaSkeleton />
      </div>
    </>
  );
}

async function GridView({
  params,
  scope,
  today,
  timeZone,
  mine,
}: {
  params: CalendarParams;
  scope: Scope;
  today: string;
  timeZone: string | undefined;
  mine: boolean;
}) {
  const month = params.view === "month";
  const range = month ? monthGridRange(params.date) : weekRange(params.date);
  const bookings = await listBookingsInRange(scope, { ...range, assignee: params.assignee, timeZone });
  const now = zonedParts(new Date().toISOString(), timeZone).time;
  // On phones the agenda shows only the month itself, not the grid's spill-over days.
  const agenda = month ? bookings.filter((b) => b.day.slice(0, 7) === params.date.slice(0, 7)) : bookings;
  const period = month ? "this month" : "this week";

  return (
    <>
      {bookings.length ? null : (
        <p className="hidden text-sm text-muted-foreground md:block">
          {mine ? "Nothing on your calendar" : "No bookings"} {period}. Use + on a day to book a visit.
        </p>
      )}
      <div className="hidden md:block">
        {month ? (
          <MonthView bookings={bookings} params={params} today={today} />
        ) : (
          <WeekView bookings={bookings} anchor={params.date} today={today} now={now} timeZone={timeZone} />
        )}
      </div>
      <div className="md:hidden">
        <AgendaView bookings={agenda} today={today} timeZone={timeZone} emptyText={`Nothing booked ${period}.`} />
      </div>
    </>
  );
}

const listTabs = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
] as const;

async function ListView({
  params,
  scope,
  page,
  today,
  timeZone,
  owners,
  canCreate,
}: {
  params: CalendarParams;
  scope: Scope;
  page: number;
  today: string;
  timeZone: string | undefined;
  owners: Option[];
  canCreate: boolean;
}) {
  const bookings = await listBookings(scope, { when: params.when, assignee: params.assignee }, page);

  return (
    <div className="space-y-4">
      <nav aria-label="Which bookings" className="flex gap-1 border-b">
        {listTabs.map((t) => {
          const active = t.value === params.when;
          return (
            <PendingLink
              key={t.value}
              href={calendarHref(params, { when: t.value }, today)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </PendingLink>
          );
        })}
      </nav>
      <BookingsTable
        rows={bookings.rows}
        owners={owners}
        today={today}
        timeZone={timeZone}
        pagination={{
          pathname: "/calendar",
          params: { view: "list", when: params.when === "past" ? "past" : undefined, assignee: params.assignee || undefined },
          page: bookings.page,
          total: bookings.total,
          noun: "bookings",
        }}
        empty={
          params.when === "upcoming" ? (
            <EmptyState
              icon={CalendarClock}
              title="Nothing booked yet"
              description="Book a site visit or meeting and it shows up here, soonest first."
              action={canCreate ? <AddBookingButton label="Book a visit" /> : undefined}
            />
          ) : (
            <EmptyState icon={History} title="No past bookings" description="Bookings move here once they're over." />
          )
        }
      />
    </div>
  );
}

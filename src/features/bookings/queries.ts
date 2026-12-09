import { createClient } from "@/lib/supabase/server";
import { addDays, zonedParts } from "@/lib/dates";
import { pageRange, toPageResult, type PageResult } from "@/lib/list-params";
import { toBookingStatus, toBookingType } from "./schemas";

const BOOKING_COLUMNS =
  "id, title, type, status, starts_at, ends_at, location, notes, contact_id, deal_id, assignee_id, contact:contacts(id, full_name), deal:deals(id, title)";

type Raw = { type: string; status: string };
const normalize = <T extends Raw>(b: T) => ({ ...b, type: toBookingType(b.type), status: toBookingStatus(b.status) });

/** The user id to filter on, or null for everyone. "" = me. */
const assigneeFor = (assignee: string, userId: string) => (assignee === "all" ? null : assignee || userId);

type Scope = { organizationId: string; userId: string };

/** Midnight UTC of a date, padded by `days` — the calendar asks a little wider and trims by time zone. */
const utcBound = (isoDate: string, days: number) => `${addDays(isoDate, days)}T00:00:00Z`;

/**
 * Bookings that start on `from` … `to` (inclusive dates, in the user's time zone), oldest first.
 * Each comes with its local `day` so the month and week views can group them.
 */
export async function listBookingsInRange(
  scope: Scope,
  { from, to, assignee, timeZone }: { from: string; to: string; assignee: string; timeZone: string | undefined }
) {
  const supabase = await createClient();
  let query = supabase
    .from("bookings")
    .select(BOOKING_COLUMNS)
    .eq("organization_id", scope.organizationId)
    .gte("starts_at", utcBound(from, -1))
    .lt("starts_at", utcBound(to, 2))
    .order("starts_at")
    .limit(1000);
  const who = assigneeFor(assignee, scope.userId);
  if (who) query = query.eq("assignee_id", who);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load bookings: ${error.message}`);
  return (data ?? [])
    .map((b) => ({ ...normalize(b), day: zonedParts(b.starts_at, timeZone).date }))
    .filter((b) => b.day >= from && b.day <= to);
}

export type Booking = Awaited<ReturnType<typeof listBookingsInRange>>[number];

/** Rows for tables (no local day needed). */
export type BookingRow = Omit<Booking, "day">;

/** One page of upcoming (soonest first) or past (latest first) bookings for the List view. */
export async function listBookings(scope: Scope, { when, assignee }: { when: "upcoming" | "past"; assignee: string }, page: number) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);
  const now = new Date().toISOString();
  let query = supabase.from("bookings").select(BOOKING_COLUMNS, { count: "exact" }).eq("organization_id", scope.organizationId);
  const who = assigneeFor(assignee, scope.userId);
  if (who) query = query.eq("assignee_id", who);
  query = when === "upcoming" ? query.gte("ends_at", now).order("starts_at") : query.lt("ends_at", now).order("starts_at", { ascending: false });
  const { data, error, count } = await query.range(from, to);
  if (error) throw new Error(`Could not load bookings: ${error.message}`);
  return toPageResult<BookingRow>((data ?? []).map(normalize), count, page);
}

/** A contact's or deal's bookings: upcoming first (soonest first), then past (latest first). */
export async function listBookingsFor(link: { contactId: string } | { dealId: string }, page: number): Promise<PageResult<BookingRow>> {
  const supabase = await createClient();
  const [column, value] = "dealId" in link ? (["deal_id", link.dealId] as const) : (["contact_id", link.contactId] as const);
  const now = new Date().toISOString();
  const count = async (upcoming: boolean) => {
    const q = supabase.from("bookings").select("id", { count: "exact", head: true }).eq(column, value);
    const { count: n, error } = await (upcoming ? q.gte("ends_at", now) : q.lt("ends_at", now));
    if (error) throw new Error(`Could not load bookings: ${error.message}`);
    return n ?? 0;
  };
  const [upcomingTotal, pastTotal] = await Promise.all([count(true), count(false)]);

  // Page across the two groups as if they were one list.
  const { from, to } = pageRange(page);
  const rows: BookingRow[] = [];
  if (from < upcomingTotal) {
    const { data, error } = await supabase
      .from("bookings")
      .select(BOOKING_COLUMNS)
      .eq(column, value)
      .gte("ends_at", now)
      .order("starts_at")
      .range(from, Math.min(to, upcomingTotal - 1));
    if (error) throw new Error(`Could not load bookings: ${error.message}`);
    rows.push(...(data ?? []).map(normalize));
  }
  if (to >= upcomingTotal && pastTotal) {
    const pastFrom = Math.max(0, from - upcomingTotal);
    const { data, error } = await supabase
      .from("bookings")
      .select(BOOKING_COLUMNS)
      .eq(column, value)
      .lt("ends_at", now)
      .order("starts_at", { ascending: false })
      .range(pastFrom, to - upcomingTotal);
    if (error) throw new Error(`Could not load bookings: ${error.message}`);
    rows.push(...(data ?? []).map(normalize));
  }
  return toPageResult(rows, upcomingTotal + pastTotal, page);
}

/** The signed-in user's bookings today (dashboard card + nav badge), in their time zone. */
export async function listMyBookingsToday(scope: Scope & { today: string; timeZone: string | undefined }) {
  const rows = await listBookingsInRange(scope, { from: scope.today, to: scope.today, assignee: "", timeZone: scope.timeZone });
  return rows.filter((b) => b.status !== "cancelled");
}

/** Scheduled bookings for one person that overlap a time slot (for the clash warning). */
export async function findClashes(
  organizationId: string,
  { assigneeId, startsAt, endsAt, excludeId }: { assigneeId: string; startsAt: string; endsAt: string; excludeId?: string }
) {
  const supabase = await createClient();
  let query = supabase
    .from("bookings")
    .select("id, title, starts_at, ends_at")
    .eq("organization_id", organizationId)
    .eq("assignee_id", assigneeId)
    .eq("status", "scheduled")
    .lt("starts_at", endsAt)
    .gt("ends_at", startsAt)
    .order("starts_at")
    .limit(5);
  if (excludeId) query = query.neq("id", excludeId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not check the calendar: ${error.message}`);
  return data ?? [];
}

export type Clash = Awaited<ReturnType<typeof findClashes>>[number];

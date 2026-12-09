import { PendingLink } from "@/components/shared/pending/pending-link";
import { addDays, formatDay, startOfMonth, startOfWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Booking } from "../queries";
import { calendarHref, type CalendarParams } from "../schemas";
import { AddBookingIconButton } from "./booking-actions";
import { BookingChip } from "./booking-chip";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PER_DAY = 3;

/** The 6-week grid that covers a month (Monday first). */
export function monthGridRange(anchor: string) {
  const from = startOfWeek(startOfMonth(anchor));
  return { from, to: addDays(from, 41) };
}

/** Month grid: up to 3 bookings a day, then "+N more" (opens that week). */
export function MonthView({
  bookings,
  params,
  today,
}: {
  bookings: Booking[];
  params: CalendarParams;
  today: string;
}) {
  const { from } = monthGridRange(params.date);
  const month = params.date.slice(0, 7);
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  const byDay = new Map<string, Booking[]>();
  for (const b of bookings) byDay.set(b.day, [...(byDay.get(b.day) ?? []), b]);

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="grid grid-cols-7 border-b bg-muted/40" aria-hidden>
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {d}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7">
        {days.map((day, i) => {
          const items = byDay.get(day) ?? [];
          const inMonth = day.slice(0, 7) === month;
          const isToday = day === today;
          const extra = items.length - PER_DAY;
          return (
            <li
              key={day}
              aria-label={`${formatDay(day)}${items.length ? `, ${items.length} booking${items.length === 1 ? "" : "s"}` : ""}`}
              className={cn(
                "group/day flex min-h-28 min-w-0 flex-col gap-1 border-b p-1.5",
                i % 7 !== 6 && "border-r",
                i >= 35 && "border-b-0",
                !inMonth && "bg-muted/30"
              )}
            >
              <div className="flex items-center justify-between">
                <PendingLink
                  href={calendarHref(params, { view: "week", date: day }, today)}
                  className={cn(
                    "grid size-6 place-items-center rounded-full text-xs font-medium hover:bg-muted",
                    !inMonth && "text-muted-foreground",
                    isToday && "bg-primary text-primary-foreground hover:bg-primary/90"
                  )}
                  aria-label={`Open the week of ${formatDay(day)}`}
                >
                  {Number(day.slice(8))}
                </PendingLink>
                {/* Shown on hover / keyboard focus; always on touch screens. */}
                <span className="opacity-0 transition-opacity group-hover/day:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
                  <AddBookingIconButton date={day} label={`Book on ${formatDay(day)}`} />
                </span>
              </div>
              {items.slice(0, PER_DAY).map((b) => (
                <BookingChip key={b.id} booking={b} />
              ))}
              {extra > 0 ? (
                <PendingLink
                  href={calendarHref(params, { view: "week", date: day }, today)}
                  className="px-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
                >
                  +{extra} more
                </PendingLink>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

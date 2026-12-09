import { addDays, formatDay, formatTime, startOfWeek, weekdayShort, zonedParts } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Booking } from "../queries";
import { AddBookingIconButton } from "./booking-actions";
import { BookingChip } from "./booking-chip";

const FIRST_HOUR = 7;
const LAST_HOUR = 21; // grid ends at 21:00
const HOUR_PX = 48;
const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i);
const GRID_MIN = FIRST_HOUR * 60;
const GRID_MAX = LAST_HOUR * 60;

export function weekRange(anchor: string) {
  const from = startOfWeek(anchor);
  return { from, to: addDays(from, 6) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

type Placed = { booking: Booking; start: number; end: number; lane: number; lanes: number };

/**
 * Lay out one day's bookings: overlapping ones share the width side by side.
 * Times outside 07:00–21:00 stick to the top / bottom edge.
 */
function placeDay(bookings: Booking[], timeZone: string | undefined): Placed[] {
  const items = bookings
    .map((booking) => {
      const s = zonedParts(booking.starts_at, timeZone);
      const e = zonedParts(booking.ends_at, timeZone);
      const rawEnd = e.date === s.date ? toMinutes(e.time) : 24 * 60;
      const start = Math.min(Math.max(toMinutes(s.time), GRID_MIN), GRID_MAX - 30);
      const end = Math.max(Math.min(rawEnd, GRID_MAX), start + 30);
      return { booking, start, end, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  // Group bookings that overlap (directly or through each other), then give each a free lane.
  const placed: Placed[] = [];
  let group: Placed[] = [];
  let groupEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    for (const item of group) {
      const free = laneEnds.findIndex((end) => end <= item.start);
      item.lane = free === -1 ? laneEnds.length : free;
      laneEnds[item.lane] = item.end;
    }
    for (const item of group) item.lanes = laneEnds.length;
    placed.push(...group);
    group = [];
  };
  for (const item of items) {
    if (group.length && item.start >= groupEnd) flush();
    group.push(item);
    groupEnd = Math.max(groupEnd, item.end);
  }
  if (group.length) flush();
  return placed;
}

/** Week time grid (Mon–Sun, 07:00–21:00), with a "now" line on today. */
export function WeekView({
  bookings,
  anchor,
  today,
  now,
  timeZone,
}: {
  bookings: Booking[];
  anchor: string;
  today: string;
  /** Current time HH:MM in the user's zone. */
  now: string;
  timeZone: string | undefined;
}) {
  const { from } = weekRange(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const nowMin = toMinutes(now);
  const showNow = nowMin >= GRID_MIN && nowMin <= GRID_MAX;

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="max-h-[70vh] overflow-auto">
        <div className="grid min-w-[52rem] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          {/* Header row */}
          <div className="sticky top-0 z-20 border-b bg-card" />
          {days.map((day) => (
            <div key={day} className="sticky top-0 z-20 flex items-center justify-between gap-1 border-b border-l bg-card px-2 py-2">
              <span className={cn("text-sm", day === today ? "font-semibold text-primary" : "text-muted-foreground")}>
                {weekdayShort(day)}{" "}
                <span
                  className={cn(
                    "inline-grid size-6 place-items-center rounded-full text-xs font-medium",
                    day === today ? "bg-primary text-primary-foreground" : "text-foreground"
                  )}
                >
                  {Number(day.slice(8))}
                </span>
              </span>
              <AddBookingIconButton date={day} label={`Book on ${formatDay(day)}`} />
            </div>
          ))}

          {/* Hour labels */}
          <div className="relative" aria-hidden>
            {HOURS.map((h) => (
              <div key={h} className="h-12 pr-2 text-right text-[0.7rem] text-muted-foreground">
                <span className="relative -top-2">{h === FIRST_HOUR ? "" : formatTime(`${h}:00`).replace(":00", "")}</span>
              </div>
            ))}
          </div>

          {/* Day columns */}
          {days.map((day) => {
            const placed = placeDay(
              bookings.filter((b) => b.day === day),
              timeZone
            );
            return (
              <div key={day} className={cn("relative border-l", day === today && "bg-primary/[0.03]")} aria-label={formatDay(day)} role="group">
                {HOURS.map((h) => (
                  <div key={h} className="h-12 border-b border-dashed border-border/60" />
                ))}
                {placed.map(({ booking, start, end, lane, lanes }) => {
                  const vars = {
                    "--top": `${((start - GRID_MIN) / 60) * HOUR_PX}px`,
                    "--height": `${((end - start) / 60) * HOUR_PX - 2}px`,
                    "--left": `${(lane / lanes) * 100}%`,
                    "--width": `${100 / lanes}%`,
                  } as React.CSSProperties;
                  return (
                    <div key={booking.id} className="absolute top-(--top) left-(--left) h-(--height) w-(--width) p-px" style={vars}>
                      <BookingChip booking={booking} className="flex h-full flex-col items-start overflow-hidden py-1">
                        <span className="w-full truncate font-medium">{booking.title}</span>
                        <span className="w-full truncate tabular-nums opacity-80">
                          {formatTime(zonedParts(booking.starts_at, timeZone).time)}
                          {booking.contact ? ` · ${booking.contact.full_name}` : ""}
                        </span>
                      </BookingChip>
                    </div>
                  );
                })}
                {day === today && showNow ? (
                  <div
                    className="pointer-events-none absolute inset-x-0 top-(--now) z-10 flex items-center"
                    style={{ "--now": `${((nowMin - GRID_MIN) / 60) * HOUR_PX}px` } as React.CSSProperties}
                    aria-hidden
                  >
                    <span className="-ml-1 size-2 rounded-full bg-destructive" />
                    <span className="h-px flex-1 bg-destructive" />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

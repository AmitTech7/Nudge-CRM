import { CalendarDays } from "lucide-react";
import { formatDay, formatTimeRange, relativeDay, weekdayShort } from "@/lib/dates";
import type { Booking } from "../queries";
import { BookingChip } from "./booking-chip";

/**
 * Day-by-day list of the bookings in a range — what Month and Week show on a phone,
 * where a grid would be unreadable.
 */
export function AgendaView({
  bookings,
  today,
  timeZone,
  emptyText,
}: {
  bookings: Booking[];
  today: string;
  timeZone: string | undefined;
  emptyText: string;
}) {
  if (!bookings.length) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <CalendarDays className="size-4" aria-hidden /> {emptyText}
      </p>
    );
  }
  const days = [...new Set(bookings.map((b) => b.day))];
  return (
    <ol className="space-y-4">
      {days.map((day) => (
        <li key={day}>
          <h3 className="mb-2 text-sm font-semibold">
            {weekdayShort(day)}, {formatDay(day, { short: true })}
            {["Today", "Tomorrow", "Yesterday"].includes(relativeDay(day, today)) ? (
              <span className="ml-2 font-normal text-muted-foreground">{relativeDay(day, today)}</span>
            ) : null}
          </h3>
          <ul className="grid gap-2">
            {bookings
              .filter((b) => b.day === day)
              .map((b) => (
                <li key={b.id}>
                  <BookingChip booking={b} className="px-3 py-2 text-sm">
                    <span className="block truncate font-medium">{b.title}</span>
                    <span className="block truncate text-xs opacity-80">
                      {formatTimeRange(b.starts_at, b.ends_at, timeZone)}
                      {b.contact ? ` · ${b.contact.full_name}` : ""}
                      {b.location ? ` · ${b.location}` : ""}
                    </span>
                  </BookingChip>
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

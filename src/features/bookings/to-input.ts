import { zonedParts } from "@/lib/dates";
import type { BookingRow } from "./queries";
import type { BookingInput } from "./schemas";

/** A loaded booking → the values its edit form starts with (times in the viewer's zone). */
export function bookingToInput(b: BookingRow, timeZone: string | undefined): BookingInput {
  const start = zonedParts(b.starts_at, timeZone);
  const end = zonedParts(b.ends_at, timeZone);
  return {
    title: b.title,
    type: b.type,
    date: start.date,
    startTime: start.time,
    // A booking that runs past midnight is edited as ending at 23:59 that day.
    endTime: end.date === start.date ? end.time : "23:59",
    location: b.location ?? "",
    contactId: b.contact_id,
    dealId: b.deal_id,
    assigneeId: b.assignee_id,
    notes: b.notes ?? "",
  };
}

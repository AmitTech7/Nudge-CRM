import { loadTaskFormOptions, type TaskFormOptions } from "@/features/tasks/options";

/** Pickers for the booking form (team, contacts, open deals) plus the viewer's time zone. */
export type BookingFormOptions = Omit<TaskFormOptions, "today"> & {
  /** Default date for new bookings (YYYY-MM-DD). */
  today: string;
  /** The viewer's IANA time zone, to show existing bookings' times. */
  timeZone: string | undefined;
};

/** Same pickers as the task form, loaded in parallel. */
export async function loadBookingFormOptions(
  organizationId: string,
  currentUserId: string,
  today: string,
  timeZone: string | undefined
): Promise<BookingFormOptions> {
  const base = await loadTaskFormOptions(organizationId, currentUserId, today);
  return { ...base, timeZone };
}

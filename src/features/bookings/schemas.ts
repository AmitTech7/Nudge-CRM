import { z } from "zod";
import type { StageColor } from "@/features/pipelines/schemas";
import { isIsoDate } from "@/lib/dates";
import { idSchema, optionalText } from "@/lib/validation";

/** Must match the `bookings.type` check constraint. Colours reuse the stage palette. */
export const bookingTypes = [
  { value: "visit", label: "Site visit", color: "teal" },
  { value: "meeting", label: "Meeting", color: "violet" },
  { value: "appointment", label: "Appointment", color: "blue" },
  { value: "pickup", label: "Pickup", color: "orange" },
  { value: "delivery", label: "Delivery", color: "amber" },
  { value: "call", label: "Call", color: "pink" },
  { value: "other", label: "Other", color: "slate" },
] as const satisfies readonly { value: string; label: string; color: StageColor }[];
export type BookingType = (typeof bookingTypes)[number]["value"];

/** Must match the `bookings.status` check constraint. */
export const bookingStatuses = [
  { value: "scheduled", label: "Scheduled" },
  { value: "done", label: "Done" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_show", label: "No-show" },
] as const;
export type BookingStatus = (typeof bookingStatuses)[number]["value"];

const typeIds = bookingTypes.map((t) => t.value) as [BookingType, ...BookingType[]];
const statusIds = bookingStatuses.map((s) => s.value) as [BookingStatus, ...BookingStatus[]];

export const toBookingType = (v: string): BookingType => (typeIds as string[]).includes(v) ? (v as BookingType) : "other";
export const toBookingStatus = (v: string): BookingStatus => (statusIds as string[]).includes(v) ? (v as BookingStatus) : "scheduled";
export const bookingTypeInfo = (t: BookingType) => bookingTypes.find((b) => b.value === t) ?? bookingTypes[bookingTypes.length - 1];
export const bookingStatusLabel = (s: BookingStatus) => bookingStatuses.find((b) => b.value === s)?.label ?? "Scheduled";
export const bookingStatusSchema = z.enum(statusIds);

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Enter a valid time" });

/**
 * The booking form. Date and times are in the user's own time zone; the browser turns them
 * into timestamps (`startsAt` / `endsAt`) before calling the server.
 */
export const bookingSchema = z
  .object({
    title: z.string().trim().min(1, { error: "What is it? e.g. Site visit: 2BHK" }).max(160, { error: "Keep it under 160 characters" }),
    type: z.enum(typeIds, { error: "Choose a type" }),
    date: z.string().refine(isIsoDate, { error: "Pick a date" }),
    startTime: time,
    endTime: time,
    location: optionalText(300),
    // Nullable so the form can start empty; required on save.
    contactId: idSchema.nullable().refine((v) => Boolean(v), { error: "Choose who it's with" }),
    dealId: idSchema.nullable(),
    assigneeId: idSchema.nullable(),
    notes: optionalText(2000),
  })
  .refine((b) => b.endTime > b.startTime, { error: "Ends before it starts", path: ["endTime"] });

export type BookingInput = z.infer<typeof bookingSchema>;

/** What the server receives: the form values plus the exact start / end timestamps. */
export const bookingPayloadSchema = z
  .object({
    values: bookingSchema,
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
  })
  .refine((p) => Date.parse(p.endsAt) > Date.parse(p.startsAt), { error: "Ends before it starts", path: ["values", "endTime"] });

export type BookingPayload = z.infer<typeof bookingPayloadSchema>;

/** "HH:MM" + minutes, capped at 23:59. */
export function addMinutes(t: string, minutes: number) {
  const [h, m] = t.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const emptyBooking = (date: string, assigneeId: string | null): BookingInput => ({
  title: "",
  type: "visit",
  date,
  startTime: "10:00",
  endTime: "11:00",
  location: "",
  contactId: null,
  dealId: null,
  assigneeId,
  notes: "",
});

// ── Calendar page URL params ─────────────────────────────────
export const calendarViews = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "list", label: "List" },
] as const;
export type CalendarView = (typeof calendarViews)[number]["value"];

export type CalendarParams = {
  view: CalendarView;
  /** Anchor date (YYYY-MM-DD): the week / month shown. */
  date: string;
  /** "" = me (default), "all" = everyone, or a member's user id. */
  assignee: string;
  /** List view tab. */
  when: "upcoming" | "past";
};

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseCalendarParams(sp: SearchParams, today: string): CalendarParams {
  const view = first(sp.view);
  const date = first(sp.date);
  const assignee = first(sp.assignee).trim();
  return {
    view: view === "month" || view === "list" ? view : "week",
    date: isIsoDate(date) ? date : today,
    assignee: assignee === "all" || idSchema.safeParse(assignee).success ? assignee : "",
    when: first(sp.when) === "past" ? "past" : "upcoming",
  };
}

/** URL for the calendar with some params changed (defaults dropped). */
export function calendarHref(p: CalendarParams, change: Partial<CalendarParams>, today: string) {
  const next = { ...p, ...change };
  const qs = new URLSearchParams();
  if (next.view !== "week") qs.set("view", next.view);
  if (next.date !== today) qs.set("date", next.date);
  if (next.assignee) qs.set("assignee", next.assignee);
  if (next.view === "list" && next.when === "past") qs.set("when", "past");
  const s = qs.toString();
  return s ? `/calendar?${s}` : "/calendar";
}

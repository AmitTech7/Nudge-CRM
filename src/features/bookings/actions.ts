"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import type { Words } from "@/lib/labels";
import { findClashes, type Clash } from "./queries";
import { bookingPayloadSchema, bookingSchema, bookingStatusSchema, type BookingPayload, type BookingStatus } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Booking not found.";

// Bookings show on the calendar, dashboard, nav badge, contact / deal pages and their timelines.
const revalidateBookings = () => revalidatePath("/", "layout");

/** Validate the form values (flat field errors) and then the timestamps the browser worked out. */
function parsePayload(input: unknown): { ok: true; data: BookingPayload } | { ok: false; result: ActionResult<never> } {
  const values = bookingSchema.safeParse((input as { values?: unknown } | null)?.values);
  if (!values.success) {
    return { ok: false, result: { ok: false, message: INVALID, fieldErrors: z.flattenError(values.error).fieldErrors } };
  }
  const payload = bookingPayloadSchema.safeParse(input);
  if (!payload.success) {
    return { ok: false, result: { ok: false, message: INVALID, fieldErrors: { endTime: ["Check the start and end times"] } } };
  }
  return { ok: true, data: payload.data };
}

const toRow = ({ values: b, startsAt, endsAt }: BookingPayload) => ({
  title: b.title.trim(),
  type: b.type,
  starts_at: startsAt,
  ends_at: endsAt,
  location: emptyToNull(b.location),
  notes: emptyToNull(b.notes),
  contact_id: b.contactId as string, // required by bookingSchema
  deal_id: b.dealId,
  assignee_id: b.assigneeId,
});

function bookingDbError(error: { code?: string; message?: string }, fallback: string, w: Words): ActionResult<never> {
  const msg = error.message ?? "";
  if (error.code === "23503") {
    if (msg.includes("deal")) return { ok: false, message: INVALID, fieldErrors: { dealId: [`That ${w.deal.oneLower} no longer exists`] } };
    return { ok: false, message: INVALID, fieldErrors: { contactId: [`That ${w.contact.oneLower} no longer exists`] } };
  }
  if (error.code === "23514" && msg.includes("another contact")) {
    return { ok: false, message: INVALID, fieldErrors: { dealId: [`That ${w.deal.oneLower} belongs to another ${w.contact.oneLower}`] } };
  }
  if (error.code === "42501") return { ok: false, message: INVALID, fieldErrors: { assigneeId: ["Choose someone from your team"] } };
  return { ok: false, message: friendlyDbError(error, fallback) };
}

export async function createBooking(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = parsePayload(input);
  if (!parsed.ok) return parsed.result;

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "create", "bookings")) return { ok: false, message: notAllowed("create", "bookings") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId })
    .select("id")
    .single();
  if (error) return bookingDbError(error, "Couldn't save the booking. Try again.", ctx.words);

  revalidateBookings();
  return { ok: true, message: "Booked", data: { id: data.id } };
}

export async function updateBooking(id: unknown, input: unknown): Promise<ActionResult> {
  const bookingId = idSchema.safeParse(id);
  if (!bookingId.success) return { ok: false, message: NOT_FOUND };
  const parsed = parsePayload(input);
  if (!parsed.ok) return parsed.result;

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "bookings")) return { ok: false, message: notAllowed("update", "bookings") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .update(toRow(parsed.data))
    .eq("id", bookingId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return bookingDbError(error, "Couldn't save the booking. Try again.", ctx.words);
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateBookings();
  return { ok: true, message: "Booking updated" };
}

const statusMessage: Record<BookingStatus, string> = {
  scheduled: "Back on the calendar",
  done: "Marked as done",
  cancelled: "Booking cancelled",
  no_show: "Marked as no-show",
};

/** Done / cancelled / no-show, or back to scheduled ("Undo"). The timeline follows automatically. */
export async function setBookingStatus(id: unknown, status: unknown): Promise<ActionResult> {
  const bookingId = idSchema.safeParse(id);
  const next = bookingStatusSchema.safeParse(status);
  if (!bookingId.success || !next.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "bookings")) return { ok: false, message: notAllowed("update", "bookings") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({ status: next.data })
    .eq("id", bookingId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't update the booking. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateBookings();
  return { ok: true, message: statusMessage[next.data] };
}

export async function deleteBooking(id: unknown): Promise<ActionResult> {
  const bookingId = idSchema.safeParse(id);
  if (!bookingId.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "bookings")) return { ok: false, message: notAllowed("delete", "bookings") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .delete()
    .eq("id", bookingId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the booking. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateBookings();
  return { ok: true, message: "Booking deleted" };
}

const clashQuery = z.object({
  assigneeId: idSchema,
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  excludeId: idSchema.optional(),
});

/** Read-only: the person's other scheduled bookings in that slot (the form warns, saving still works). */
export async function checkBookingClashes(input: unknown): Promise<Clash[]> {
  const parsed = clashQuery.safeParse(input);
  if (!parsed.success || Date.parse(parsed.data.endsAt) <= Date.parse(parsed.data.startsAt)) return [];
  const ctx = await getOrgContext();
  if (!ctx) return [];
  try {
    return await findClashes(ctx.organizationId, parsed.data);
  } catch {
    return []; // a warning only — never block the form
  }
}

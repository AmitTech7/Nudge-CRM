import { z } from "zod";
import { idSchema } from "@/lib/validation";

/** Entries people add by hand. Must match the `activities.type` check constraint and RLS policies. */
export const manualTypes = [
  { value: "note", label: "Note", action: "Add note", placeholder: "What should the team know?" },
  { value: "call", label: "Call", action: "Log call", placeholder: "What did you talk about?" },
  { value: "email", label: "Email", action: "Log email", placeholder: "What was the email about?" },
  { value: "whatsapp", label: "WhatsApp", action: "Log WhatsApp", placeholder: "What did you send or receive?" },
  { value: "meeting", label: "Meeting", action: "Log meeting", placeholder: "How did the meeting go?" },
] as const;
export type ManualType = (typeof manualTypes)[number]["value"];

/** Entries written by database triggers — never edited by people. */
export const systemTypes = [
  "deal_created",
  "stage_changed",
  "task_completed",
  "deal_deleted",
  "booking_scheduled",
  "booking_rescheduled",
  "booking_done",
  "booking_cancelled",
  "booking_no_show",
  "quote_sent",
  "quote_accepted",
  "quote_declined",
  "payment_received",
  "document_uploaded",
  "lead_captured",
] as const;
export type SystemType = (typeof systemTypes)[number];
export type ActivityType = ManualType | SystemType;

const manualIds = manualTypes.map((t) => t.value) as [ManualType, ...ManualType[]];

export const isManualType = (v: string): v is ManualType => (manualIds as string[]).includes(v);
export const toActivityType = (v: string): ActivityType =>
  isManualType(v) || (systemTypes as readonly string[]).includes(v) ? (v as ActivityType) : "note";
export const manualTypeInfo = (t: ManualType) => manualTypes.find((m) => m.value === t) ?? manualTypes[0];

export const activitySchema = z.object({
  type: z.enum(manualIds, { error: "Choose what you're logging" }),
  body: z.string().trim().min(1, { error: "Write something first" }).max(5000, { error: "Keep it under 5000 characters" }),
  /**
   * When it happened. "" = now. The form holds a datetime-local value and sends an ISO
   * timestamp (converted in the browser, which knows the user's time zone).
   */
  occurredAt: z.string().refine((v) => v === "" || !Number.isNaN(Date.parse(v)), { error: "Enter a valid date and time" }),
  /**
   * Which of the contact's deals it's about. "" = general (no deal).
   * Left out when the form has no deal picker (e.g. adding on a deal page) = keep as is.
   */
  dealId: z.union([z.literal(""), idSchema], { error: "Pick one from the list" }).optional(),
});

export type ActivityInput = z.infer<typeof activitySchema>;

export const emptyActivity = (type: ManualType = "note", dealId?: string): ActivityInput => ({
  type,
  body: "",
  occurredAt: "",
  ...(dealId === undefined ? {} : { dealId }),
});

/** Contact timeline filter (`?activityDeal=`): one deal, only entries without a deal, or everything. */
export type DealFilter = { kind: "all" } | { kind: "general" } | { kind: "deal"; dealId: string };

export function parseDealFilter(sp: Record<string, string | string[] | undefined>): DealFilter {
  const raw = sp.activityDeal;
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "general") return { kind: "general" };
  if (v && idSchema.safeParse(v).success) return { kind: "deal", dealId: v };
  return { kind: "all" };
}

/** URL value for a filter (undefined = "All", dropped from the URL). */
export const dealFilterParam = (f: DealFilter) => (f.kind === "general" ? "general" : f.kind === "deal" ? f.dealId : undefined);

/** What a new entry is about: a contact, a deal (its contact is filled in by the database), or both. */
export const activityLinkSchema = z
  .object({ contactId: idSchema.optional(), dealId: idSchema.optional() })
  .refine((l) => Boolean(l.contactId || l.dealId), { error: "Pick who or what it's about" });

export type ActivityLink = z.infer<typeof activityLinkSchema>;

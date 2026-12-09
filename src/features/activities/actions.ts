"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, canChangeOwn, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import type { Words } from "@/lib/labels";
import { activityLinkSchema, activitySchema, isManualType, manualTypeInfo, type ActivityInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "This entry no longer exists.";
/** A little slack for clock differences between the browser and the server. */
const FUTURE_SLACK_MS = 5 * 60 * 1000;

const inFuture = (iso: string) => Date.parse(iso) > Date.now() + FUTURE_SLACK_MS;
const futureError: ActionResult<never> = {
  ok: false,
  message: INVALID,
  fieldErrors: { occurredAt: ["That's in the future — log things that already happened"] },
};

/** Refresh the contact and deal pages that show this entry (and the deal it was moved away from). */
function revalidateTimeline(row: { contact_id: string | null; deal_id: string | null }, previousDealId?: string | null) {
  if (row.contact_id) revalidatePath(`/contacts/${row.contact_id}`);
  if (row.deal_id) revalidatePath(`/deals/${row.deal_id}`);
  if (previousDealId && previousDealId !== row.deal_id) revalidatePath(`/deals/${previousDealId}`);
}

function activityDbError(error: { code?: string; message?: string }, fallback: string, w: Words): ActionResult<never> {
  if (error.code === "23503") return { ok: false, message: `That ${w.contact.oneLower} or ${w.deal.oneLower} no longer exists. Refresh the page.` };
  if (error.code === "23514" && error.message?.includes("another contact")) {
    return { ok: false, message: INVALID, fieldErrors: { dealId: [`That ${w.deal.oneLower} belongs to another ${w.contact.oneLower}`] } };
  }
  if (error.code === "42501") return { ok: false, message: notAllowed("update", "activities") };
  return { ok: false, message: friendlyDbError(error, fallback) };
}

const toRow = (a: ActivityInput) => ({
  type: a.type,
  body: a.body.trim(),
  ...(a.occurredAt ? { occurred_at: new Date(a.occurredAt).toISOString() } : {}),
  ...(a.dealId === undefined ? {} : { deal_id: a.dealId || null }),
});

export async function addActivity(link: unknown, input: unknown): Promise<ActionResult> {
  const target = activityLinkSchema.safeParse(link);
  const parsed = activitySchema.safeParse(input);
  if (!target.success) return { ok: false, message: "Pick who or what it's about." };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  if (parsed.data.occurredAt && inFuture(parsed.data.occurredAt)) return futureError;

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "create", "activities")) return { ok: false, message: notAllowed("create", "activities") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activities")
    .insert({
      ...toRow(parsed.data),
      organization_id: ctx.organizationId,
      contact_id: target.data.contactId ?? null,
      // On a deal page the page's deal wins; on a contact page the picked deal (or none).
      deal_id: target.data.dealId ?? (parsed.data.dealId || null),
    })
    .select("contact_id, deal_id")
    .single();
  if (error) return activityDbError(error, "Couldn't save it. Try again.", ctx.words);

  revalidateTimeline(data);
  return { ok: true, message: parsed.data.type === "note" ? "Note added" : `${manualTypeInfo(parsed.data.type).label} logged` };
}

type Owned =
  | { ok: true; supabase: Awaited<ReturnType<typeof createClient>>; organizationId: string; id: string; dealId: string | null; words: Words }
  | { ok: false; result: ActionResult<never> };

const refuse = (message: string): Owned => ({ ok: false, result: { ok: false, message } });

/** Loads the entry and checks the author-or-admin rule, so refusals get a clear message. */
async function loadOwned(id: unknown, action: "update" | "delete"): Promise<Owned> {
  const entryId = idSchema.safeParse(id);
  if (!entryId.success) return refuse(NOT_FOUND);

  const ctx = await getOrgContext();
  if (!ctx) return refuse(SIGNED_OUT);

  const supabase = await createClient();
  const { data: entry } = await supabase
    .from("activities")
    .select("id, type, created_by, deal_id")
    .eq("id", entryId.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!entry) return refuse(NOT_FOUND);
  if (!isManualType(entry.type)) return refuse("Automatic entries can't be changed.");
  if (!canChangeOwn(ctx.role, action, "activities", entry.created_by === ctx.userId)) {
    return refuse(notAllowed(action, "activities"));
  }
  return { ok: true, supabase, organizationId: ctx.organizationId, id: entry.id, dealId: entry.deal_id, words: ctx.words };
}

export async function updateActivity(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = activitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  if (parsed.data.occurredAt && inFuture(parsed.data.occurredAt)) return futureError;

  const owned = await loadOwned(id, "update");
  if (!owned.ok) return owned.result;

  const { data, error } = await owned.supabase
    .from("activities")
    .update(toRow(parsed.data))
    .eq("id", owned.id)
    .eq("organization_id", owned.organizationId)
    .select("contact_id, deal_id");
  if (error) return activityDbError(error, "Couldn't save it. Try again.", owned.words);
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTimeline(data[0], owned.dealId);
  return { ok: true, message: "Saved" };
}

export async function deleteActivity(id: unknown): Promise<ActionResult> {
  const owned = await loadOwned(id, "delete");
  if (!owned.ok) return owned.result;

  const { data, error } = await owned.supabase
    .from("activities")
    .delete()
    .eq("id", owned.id)
    .eq("organization_id", owned.organizationId)
    .select("contact_id, deal_id");
  if (error) return activityDbError(error, "Couldn't delete it. Try again.", owned.words);
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTimeline(data[0]);
  return { ok: true, message: "Deleted" };
}

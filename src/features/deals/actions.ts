"use server";

import { can, notAllowed } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { dealSchema, parseMoney, type DealInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Deal not found.";

const toRow = (d: DealInput) => ({
  title: d.title.trim(),
  contact_id: d.contactId,
  company_id: d.companyId,
  stage_id: d.stageId,
  value: parseMoney(d.value),
  expected_close_date: d.expectedCloseDate || null,
  owner_id: d.ownerId,
  notes: emptyToNull(d.notes),
});

type Links = { id?: string; contact_id?: string | null; company_id?: string | null };

/**
 * Refresh the board, the deal page and the contact/company pages that list it.
 * Deal changes also create, reschedule or remove tasks (DB trigger / cascade), so the
 * dashboard layout is refreshed too: /tasks, the "Due today" card and the sidebar badge.
 */
function revalidateDeal(...links: Links[]) {
  revalidatePath("/", "layout");
  revalidatePath("/deals");
  for (const l of links) {
    if (l.id) revalidatePath(`/deals/${l.id}`);
    if (l.contact_id) revalidatePath(`/contacts/${l.contact_id}`);
    if (l.company_id) revalidatePath(`/companies/${l.company_id}`);
  }
}

/** A linked contact/company/stage that isn't in this organization (or was deleted) → field errors. */
function dealDbError(error: { code?: string; message?: string }, fallback: string): ActionResult<never> {
  if (error.code === "23503") {
    const msg = error.message ?? "";
    if (msg.includes("contact")) return { ok: false, message: INVALID, fieldErrors: { contactId: ["That contact no longer exists"] } };
    if (msg.includes("company")) return { ok: false, message: INVALID, fieldErrors: { companyId: ["That company no longer exists"] } };
    return { ok: false, message: INVALID, fieldErrors: { stageId: ["That stage no longer exists. Refresh and try again"] } };
  }
  if (error.code === "42501") return { ok: false, message: INVALID, fieldErrors: { ownerId: ["Choose someone from your team"] } };
  return { ok: false, message: friendlyDbError(error, fallback) };
}

export async function createDeal(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = dealSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId })
    .select("id, contact_id, company_id")
    .single();
  if (error) return dealDbError(error, "Couldn't save the deal. Try again.");

  revalidateDeal(data);
  return { ok: true, message: "Deal added", data: { id: data.id } };
}

export async function updateDeal(id: unknown, input: unknown): Promise<ActionResult> {
  const dealId = idSchema.safeParse(id);
  const parsed = dealSchema.safeParse(input);
  if (!dealId.success) return { ok: false, message: NOT_FOUND };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("deals")
    .select("contact_id, company_id")
    .eq("id", dealId.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!before) return { ok: false, message: NOT_FOUND };

  const { data, error } = await supabase
    .from("deals")
    .update(toRow(parsed.data))
    .eq("id", dealId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id, contact_id, company_id");
  if (error) return dealDbError(error, "Couldn't save the deal. Try again.");
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateDeal(data[0], before);
  return { ok: true, message: "Deal updated" };
}

/** Move a deal to another stage (board drag and drop / "Move to…" menu). */
export async function moveDeal(id: unknown, stageId: unknown): Promise<ActionResult> {
  const dealId = idSchema.safeParse(id);
  const toStage = idSchema.safeParse(stageId);
  if (!dealId.success) return { ok: false, message: NOT_FOUND };
  if (!toStage.success) return { ok: false, message: "That stage doesn't exist. Refresh the board." };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "deals")) return { ok: false, message: notAllowed("update", "deals") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .update({ stage_id: toStage.data })
    .eq("id", dealId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id, contact_id, company_id, stage:stages(name)");
  if (error) {
    if (error.code === "23503") return { ok: false, message: "That stage no longer exists. Refresh the board." };
    return { ok: false, message: friendlyDbError(error, "Couldn't move the deal. Try again.") };
  }
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateDeal(data[0]);
  const stageName = data[0].stage?.name;
  return { ok: true, message: stageName ? `Moved to ${stageName}` : "Deal moved" };
}

export async function deleteDeal(id: unknown): Promise<ActionResult> {
  const dealId = idSchema.safeParse(id);
  if (!dealId.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "deals")) return { ok: false, message: notAllowed("delete", "deals") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .delete()
    .eq("id", dealId.data)
    .eq("organization_id", ctx.organizationId)
    .select("contact_id, company_id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the deal. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateDeal(data[0]);
  return { ok: true, message: "Deal deleted", redirectTo: "/deals" };
}

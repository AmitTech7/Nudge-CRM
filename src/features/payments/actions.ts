"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { balanceDueSchema, paymentSchema, type PaymentInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Payment not found.";
const DEAL_NOT_FOUND = "Not found. Refresh and try again.";

// Payments show on the deal page (balance + timeline), the contact's timeline and /quotes.
const revalidatePayments = () => revalidatePath("/", "layout");

const toRow = (p: PaymentInput) => ({
  amount: Number(p.amount.replace(/,/g, "")),
  paid_on: p.paidOn,
  method: p.method,
  reference: emptyToNull(p.reference),
  note: emptyToNull(p.note),
});

function parse(input: unknown): { ok: true; data: PaymentInput } | { ok: false; result: ActionResult<never> } {
  const parsed = paymentSchema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, result: { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors } };
}

export async function createPayment(dealId: unknown, input: unknown): Promise<ActionResult> {
  const deal = idSchema.safeParse(dealId);
  if (!deal.success) return { ok: false, message: DEAL_NOT_FOUND };
  const parsed = parse(input);
  if (!parsed.ok) return parsed.result;

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "create", "payments")) return { ok: false, message: notAllowed("create", "payments") };

  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({
    ...toRow(parsed.data),
    deal_id: deal.data,
    organization_id: ctx.organizationId,
    created_by: ctx.userId,
  });
  if (error) {
    if (error.code === "23503") return { ok: false, message: `This ${ctx.words.deal.oneLower} no longer exists. Refresh and try again.` };
    return { ok: false, message: friendlyDbError(error, "Couldn't record the payment. Try again.") };
  }

  revalidatePayments();
  return { ok: true, message: "Payment recorded" };
}

export async function updatePayment(id: unknown, input: unknown): Promise<ActionResult> {
  const payment = idSchema.safeParse(id);
  if (!payment.success) return { ok: false, message: NOT_FOUND };
  const parsed = parse(input);
  if (!parsed.ok) return parsed.result;

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "payments")) return { ok: false, message: notAllowed("update", "payments") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .update(toRow(parsed.data))
    .eq("id", payment.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't save the payment. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidatePayments();
  return { ok: true, message: "Payment updated" };
}

export async function deletePayment(id: unknown): Promise<ActionResult> {
  const payment = idSchema.safeParse(id);
  if (!payment.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "payments")) return { ok: false, message: notAllowed("delete", "payments") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .delete()
    .eq("id", payment.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the payment. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidatePayments();
  return { ok: true, message: "Payment deleted" };
}

/** The deal's optional "balance due by" date ("" clears it). */
export async function setBalanceDueDate(dealId: unknown, input: unknown): Promise<ActionResult> {
  const deal = idSchema.safeParse(dealId);
  if (!deal.success) return { ok: false, message: DEAL_NOT_FOUND };
  const parsed = balanceDueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "payments")) return { ok: false, message: notAllowed("update", "payments") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .update({ balance_due_on: parsed.data.dueOn || null })
    .eq("id", deal.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't save the date. Try again.") };
  if (!data.length) return { ok: false, message: `${ctx.words.deal.one} not found.` };

  revalidatePayments();
  return { ok: true, message: parsed.data.dueOn ? "Due date saved" : "Due date removed" };
}

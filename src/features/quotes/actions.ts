"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import type { Words } from "@/lib/labels";
import { quoteNumber, quoteSchema, quoteStatusSchema, toNumber, type QuoteStatus } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Quote not found.";

// Quotes show on the deal page (and its value / timeline), the contact's timeline and /quotes.
const revalidateQuotes = () => revalidatePath("/", "layout");

/** Create a quote on a deal (no `quoteId`) or replace an existing one's details and lines. */
export async function saveQuote(dealId: unknown, input: unknown, quoteId?: unknown): Promise<ActionResult<{ id: string }>> {
  const deal = idSchema.safeParse(dealId);
  if (!deal.success) return { ok: false, message: "Not found. Refresh and try again." };
  const existing = quoteId === undefined ? null : idSchema.safeParse(quoteId);
  if (existing && !existing.success) return { ok: false, message: NOT_FOUND };

  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  const action = existing ? "update" : "create";
  if (!can(ctx.role, action, "quotes")) return { ok: false, message: notAllowed(action, "quotes") };

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_quote", {
    p_deal_id: deal.data,
    p_title: v.title.trim(),
    p_valid_until: v.validUntil || null,
    p_tax_percent: toNumber(v.taxPercent),
    p_notes: emptyToNull(v.notes),
    p_items: v.items.map((i) => ({
      description: i.description.trim(),
      quantity: toNumber(i.quantity),
      unit_price: toNumber(i.unitPrice),
      discount_percent: toNumber(i.discountPercent),
    })),
    p_quote_id: existing?.data ?? null,
  });
  if (error) {
    if (error.code === "23503") return { ok: false, message: `This ${ctx.words.deal.oneLower} no longer exists. Refresh and try again.` };
    return { ok: false, message: friendlyDbError(error, "Couldn't save the quote. Try again.") };
  }
  if (!data) return { ok: false, message: NOT_FOUND };

  revalidateQuotes();
  return { ok: true, message: existing ? "Quote updated" : "Quote created", data: { id: data } };
}

const statusMessage = (status: QuoteStatus, w: Words): string =>
  ({
    draft: "Back to draft",
    sent: "Marked as sent",
    accepted: `Accepted 🎉 The ${w.deal.oneLower} value now matches this quote.`,
    declined: "Marked as declined",
  })[status];

/** Draft / sent / accepted / declined. Accepting sets the deal value; the timeline follows. */
export async function setQuoteStatus(id: unknown, status: unknown): Promise<ActionResult> {
  const quote = idSchema.safeParse(id);
  const next = quoteStatusSchema.safeParse(status);
  if (!quote.success || !next.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "quotes")) return { ok: false, message: notAllowed("update", "quotes") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotes")
    .update({ status: next.data })
    .eq("id", quote.data)
    .eq("organization_id", ctx.organizationId)
    .select("number");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't update the quote. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateQuotes();
  return { ok: true, message: `${quoteNumber(data[0].number)}: ${statusMessage(next.data, ctx.words)}` };
}

export async function deleteQuote(id: unknown): Promise<ActionResult> {
  const quote = idSchema.safeParse(id);
  if (!quote.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "quotes")) return { ok: false, message: notAllowed("delete", "quotes") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotes")
    .delete()
    .eq("id", quote.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the quote. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateQuotes();
  return { ok: true, message: "Quote deleted" };
}

"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { emptyToNull, friendlyDbError } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { leadFormSettingsSchema, leadSchema, type LeadInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const ADMINS_ONLY = "Only admins can change the lead form.";

/** 20 URL-safe random characters for the public link. */
const newPublicKey = () => randomBytes(15).toString("base64url");

/** A hash of the visitor's IP (never stored as is), only used for rate limits. */
async function visitorHash(formKey: string): Promise<string | null> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  if (!ip) return null;
  return createHash("sha256").update(`${formKey}:${ip}`).digest("hex").slice(0, 32);
}

const leadFields = new Set<string>(["firstName", "lastName", "email", "phone", "message"]);

/**
 * Public: a visitor sends the lead form. No session needed; the database function checks
 * the form is on, validates again, applies rate limits and creates the contact, deal and task.
 */
export async function submitLead(formKey: unknown, input: unknown): Promise<ActionResult> {
  const key = z.string().regex(/^[A-Za-z0-9_-]{16,40}$/).safeParse(formKey);
  if (!key.success) return { ok: false, message: "This form isn't available." };
  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const lead: LeadInput = parsed.data;
  // Spam trap filled in: pretend it worked, save nothing.
  if (lead.website.trim()) return { ok: true, message: "Sent" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_lead", {
    p_key: key.data,
    p_first_name: lead.firstName,
    p_last_name: lead.lastName,
    p_email: lead.email,
    p_phone: lead.phone,
    p_message: emptyToNull(lead.message),
    p_visitor: await visitorHash(key.data),
  });

  if (error) {
    if (error.code === "NDG01") return { ok: false, message: "This form isn't taking enquiries right now." };
    if (error.code === "NDG02") return { ok: false, message: error.message };
    if (error.code === "22023" && error.hint && leadFields.has(error.hint)) {
      return { ok: false, message: INVALID, fieldErrors: { [error.hint]: [error.message] } };
    }
    console.error("submit_lead failed", error.code, error.message);
    return { ok: false, message: "Couldn't send your details. Please try again." };
  }
  return { ok: true, message: "Sent" };
}

/** Admins: save the form settings (creates the form, with its link, the first time). */
export async function saveLeadForm(input: unknown): Promise<ActionResult> {
  const parsed = leadFormSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: ADMINS_ONLY };

  const v = parsed.data;
  const row = {
    enabled: v.enabled,
    heading: v.heading.trim(),
    intro: emptyToNull(v.intro),
    thank_you: v.thankYou.trim(),
    ask_message: v.askMessage,
    owner_id: v.ownerId,
  };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lead_forms")
    .update(row)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return leadFormDbError(error);
  if (!data.length) {
    const { error: insertError } = await supabase
      .from("lead_forms")
      .insert({ ...row, organization_id: ctx.organizationId, public_key: newPublicKey(), created_by: ctx.userId });
    if (insertError) return leadFormDbError(insertError);
  }

  revalidatePath("/settings");
  return { ok: true, message: v.enabled ? "Lead form saved. It's live." : "Lead form saved. It's turned off." };
}

/** Admins: replace the public link. The old link stops working at once. */
export async function newLeadFormLink(): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: ADMINS_ONLY };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lead_forms")
    .update({ public_key: newPublicKey() })
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return leadFormDbError(error);
  if (!data.length) return { ok: false, message: "Save the lead form first." };

  revalidatePath("/settings");
  return { ok: true, message: "New link ready. The old link no longer works." };
}

function leadFormDbError(error: { code?: string; message?: string }): ActionResult<never> {
  if (error.code === "42501") return { ok: false, message: "Pick a lead owner from your team." };
  return { ok: false, message: friendlyDbError(error, "Couldn't save the lead form. Try again.") };
}

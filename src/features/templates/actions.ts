"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { countryCodeSchema, templateSchema, type TemplateInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Template not found.";

// Templates are used in the "Message" panel on contact and deal pages.
const revalidateTemplates = () => revalidatePath("/", "layout");

const toRow = (t: TemplateInput) => ({
  name: t.name.trim(),
  channel: t.channel,
  subject: t.channel === "whatsapp" ? null : emptyToNull(t.subject),
  body: t.body.trim(),
});

function templateDbError(error: { code?: string; message?: string }, fallback: string): ActionResult<never> {
  if (error.code === "23505") {
    return { ok: false, message: INVALID, fieldErrors: { name: ["You already have a template with this name"] } };
  }
  return { ok: false, message: friendlyDbError(error, fallback) };
}

export async function createTemplate(input: unknown): Promise<ActionResult> {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "create", "templates")) return { ok: false, message: notAllowed("create", "templates") };

  const supabase = await createClient();
  const { error } = await supabase
    .from("message_templates")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId, created_by: ctx.userId });
  if (error) return templateDbError(error, "Couldn't save the template. Try again.");

  revalidateTemplates();
  return { ok: true, message: "Template added" };
}

export async function updateTemplate(id: unknown, input: unknown): Promise<ActionResult> {
  const templateId = idSchema.safeParse(id);
  if (!templateId.success) return { ok: false, message: NOT_FOUND };
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "templates")) return { ok: false, message: notAllowed("update", "templates") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_templates")
    .update(toRow(parsed.data))
    .eq("id", templateId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return templateDbError(error, "Couldn't save the template. Try again.");
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTemplates();
  return { ok: true, message: "Template updated" };
}

export async function deleteTemplate(id: unknown): Promise<ActionResult> {
  const templateId = idSchema.safeParse(id);
  if (!templateId.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "templates")) return { ok: false, message: notAllowed("delete", "templates") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_templates")
    .delete()
    .eq("id", templateId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the template. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTemplates();
  return { ok: true, message: "Template deleted" };
}

/** Admins set the country code added to local numbers for WhatsApp links ("" clears it). */
export async function updateCountryCode(input: unknown): Promise<ActionResult> {
  const parsed = countryCodeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: "Only admins can change the country code." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ whatsapp_country_code: parsed.data.countryCode || null })
    .eq("id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't save the country code. Try again.") };
  if (!data.length) return { ok: false, message: "Only admins can change the country code." };

  revalidatePath("/", "layout");
  return { ok: true, message: parsed.data.countryCode ? "Country code saved" : "Country code removed" };
}

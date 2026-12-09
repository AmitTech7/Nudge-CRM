"use server";

import { can, notAllowed } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorToResult, emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { documentPathsFor, removeStoredFiles } from "@/features/documents/storage";
import { checkCustomValues, customDbError } from "@/features/custom-fields/server";
import { companySchema, type CompanyInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
/** Before the session is checked (malformed id), so without the workspace's own word. */
const NOT_FOUND = "We couldn't find that. Refresh the page and try again.";

const toRow = (c: CompanyInput) => ({
  name: c.name.trim(),
  website: emptyToNull(c.website),
  email: emptyToNull(c.email)?.toLowerCase() ?? null,
  phone: emptyToNull(c.phone),
  address: emptyToNull(c.address),
  tags: [...new Set(c.tags.map((t) => t.toLowerCase()))],
  owner_id: c.ownerId,
});

export async function createCompany(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const custom = await checkCustomValues({ organizationId: ctx.organizationId, entity: "company", values: parsed.data.custom });
  if (!custom.ok) return custom.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId, ...(custom.data ? { custom_data: custom.data } : {}) })
    .select("id")
    .single();
  if (error) return customDbError(error) ?? dbErrorToResult(error, ctx.words.company, `Couldn't save the ${ctx.words.company.oneLower}. Try again.`);

  revalidatePath("/companies");
  return { ok: true, message: `${ctx.words.company.one} added`, data: { id: data.id } };
}

export async function updateCompany(id: unknown, input: unknown): Promise<ActionResult> {
  const companyId = idSchema.safeParse(id);
  const parsed = companySchema.safeParse(input);
  if (!companyId.success) return { ok: false, message: NOT_FOUND };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("companies")
    .select("custom_data")
    .eq("id", companyId.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!before) return { ok: false, message: `${ctx.words.company.one} not found.` };
  const custom = await checkCustomValues({
    organizationId: ctx.organizationId,
    entity: "company",
    values: parsed.data.custom,
    current: before.custom_data,
  });
  if (!custom.ok) return custom.result;

  const { data, error } = await supabase
    .from("companies")
    .update({ ...toRow(parsed.data), ...(custom.data ? { custom_data: custom.data } : {}) })
    .eq("id", companyId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return customDbError(error) ?? dbErrorToResult(error, ctx.words.company, `Couldn't save the ${ctx.words.company.oneLower}. Try again.`);
  if (!data.length) return { ok: false, message: `${ctx.words.company.one} not found.` };

  revalidatePath("/companies");
  revalidatePath(`/companies/${companyId.data}`);
  return { ok: true, message: `${ctx.words.company.one} updated` };
}

export async function deleteCompany(id: unknown): Promise<ActionResult> {
  const companyId = idSchema.safeParse(id);
  if (!companyId.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "companies")) return { ok: false, message: notAllowed("delete", "companies", ctx.words) };

  const supabase = await createClient();
  // Its documents go with it: note their files now, remove them once the delete succeeded.
  const files = await documentPathsFor({ companyId: companyId.data });
  const { data, error } = await supabase
    .from("companies")
    .delete()
    .eq("id", companyId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, `Couldn't delete the ${ctx.words.company.oneLower}. Try again.`) };
  if (!data.length) return { ok: false, message: `${ctx.words.company.one} not found.` };
  await removeStoredFiles(supabase, files);

  revalidatePath("/companies");
  revalidatePath("/contacts");
  return { ok: true, message: `${ctx.words.company.one} deleted`, redirectTo: "/companies" };
}

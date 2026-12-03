"use server";

import { can, notAllowed } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorToResult, emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { companySchema, type CompanyInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";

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

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId })
    .select("id")
    .single();
  if (error) return dbErrorToResult(error, "company", "Couldn't save the company. Try again.");

  revalidatePath("/companies");
  return { ok: true, message: "Company added", data: { id: data.id } };
}

export async function updateCompany(id: unknown, input: unknown): Promise<ActionResult> {
  const companyId = idSchema.safeParse(id);
  const parsed = companySchema.safeParse(input);
  if (!companyId.success) return { ok: false, message: "Company not found." };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .update(toRow(parsed.data))
    .eq("id", companyId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return dbErrorToResult(error, "company", "Couldn't save the company. Try again.");
  if (!data.length) return { ok: false, message: "Company not found." };

  revalidatePath("/companies");
  revalidatePath(`/companies/${companyId.data}`);
  return { ok: true, message: "Company updated" };
}

export async function deleteCompany(id: unknown): Promise<ActionResult> {
  const companyId = idSchema.safeParse(id);
  if (!companyId.success) return { ok: false, message: "Company not found." };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "companies")) return { ok: false, message: notAllowed("delete", "companies") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .delete()
    .eq("id", companyId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the company. Try again.") };
  if (!data.length) return { ok: false, message: "Company not found." };

  revalidatePath("/companies");
  revalidatePath("/contacts");
  return { ok: true, message: "Company deleted", redirectTo: "/companies" };
}

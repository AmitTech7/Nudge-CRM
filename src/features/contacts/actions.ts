"use server";

import { can, notAllowed } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorToResult, emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { contactSchema, type ContactInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";

const toRow = (c: ContactInput) => ({
  first_name: c.firstName.trim(),
  last_name: emptyToNull(c.lastName),
  email: emptyToNull(c.email)?.toLowerCase() ?? null,
  phone: emptyToNull(c.phone),
  company_id: c.companyId,
  source: c.source,
  tags: [...new Set(c.tags.map((t) => t.toLowerCase()))],
  owner_id: c.ownerId,
});

function revalidateContacts(id?: string, companyId?: string | null) {
  revalidatePath("/contacts");
  if (id) revalidatePath(`/contacts/${id}`);
  if (companyId) revalidatePath(`/companies/${companyId}`);
}

export async function createContact(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId })
    .select("id")
    .single();
  if (error) return dbErrorToResult(error, "contact", "Couldn't save the contact. Try again.");

  revalidateContacts(undefined, parsed.data.companyId);
  return { ok: true, message: "Contact added", data: { id: data.id } };
}

export async function updateContact(id: unknown, input: unknown): Promise<ActionResult> {
  const contactId = idSchema.safeParse(id);
  const parsed = contactSchema.safeParse(input);
  if (!contactId.success) return { ok: false, message: "Contact not found." };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .update(toRow(parsed.data))
    .eq("id", contactId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return dbErrorToResult(error, "contact", "Couldn't save the contact. Try again.");
  if (!data.length) return { ok: false, message: "Contact not found." };

  revalidateContacts(contactId.data, parsed.data.companyId);
  return { ok: true, message: "Contact updated" };
}

export async function deleteContact(id: unknown): Promise<ActionResult> {
  const contactId = idSchema.safeParse(id);
  if (!contactId.success) return { ok: false, message: "Contact not found." };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "contacts")) return { ok: false, message: notAllowed("delete", "contacts") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .delete()
    .eq("id", contactId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id, company_id");
  if (error) {
    if (error.code === "23503") {
      return { ok: false, message: "This contact has deals. Delete those deals or move them to another contact first." };
    }
    return { ok: false, message: friendlyDbError(error, "Couldn't delete the contact. Try again.") };
  }
  if (!data.length) return { ok: false, message: "Contact not found." };

  revalidateContacts(undefined, data[0].company_id);
  return { ok: true, message: "Contact deleted", redirectTo: "/contacts" };
}

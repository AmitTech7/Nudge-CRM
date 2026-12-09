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
import { contactSchema, type ContactInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
/** Before the session is checked (malformed id), so without the workspace's own word. */
const NOT_FOUND = "We couldn't find that. Refresh the page and try again.";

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

  const custom = await checkCustomValues({ organizationId: ctx.organizationId, entity: "contact", values: parsed.data.custom });
  if (!custom.ok) return custom.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId, ...(custom.data ? { custom_data: custom.data } : {}) })
    .select("id")
    .single();
  if (error) return customDbError(error) ?? dbErrorToResult(error, ctx.words.contact, `Couldn't save the ${ctx.words.contact.oneLower}. Try again.`);

  revalidateContacts(undefined, parsed.data.companyId);
  return { ok: true, message: `${ctx.words.contact.one} added`, data: { id: data.id } };
}

export async function updateContact(id: unknown, input: unknown): Promise<ActionResult> {
  const contactId = idSchema.safeParse(id);
  const parsed = contactSchema.safeParse(input);
  if (!contactId.success) return { ok: false, message: NOT_FOUND };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("contacts")
    .select("custom_data")
    .eq("id", contactId.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!before) return { ok: false, message: `${ctx.words.contact.one} not found.` };
  const custom = await checkCustomValues({
    organizationId: ctx.organizationId,
    entity: "contact",
    values: parsed.data.custom,
    current: before.custom_data,
  });
  if (!custom.ok) return custom.result;

  const { data, error } = await supabase
    .from("contacts")
    .update({ ...toRow(parsed.data), ...(custom.data ? { custom_data: custom.data } : {}) })
    .eq("id", contactId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return customDbError(error) ?? dbErrorToResult(error, ctx.words.contact, `Couldn't save the ${ctx.words.contact.oneLower}. Try again.`);
  if (!data.length) return { ok: false, message: `${ctx.words.contact.one} not found.` };

  revalidateContacts(contactId.data, parsed.data.companyId);
  return { ok: true, message: `${ctx.words.contact.one} updated` };
}

export async function deleteContact(id: unknown): Promise<ActionResult> {
  const contactId = idSchema.safeParse(id);
  if (!contactId.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "contacts")) return { ok: false, message: notAllowed("delete", "contacts", ctx.words) };

  const supabase = await createClient();
  // Its documents go with it: note their files now, remove them once the delete succeeded.
  const files = await documentPathsFor({ contactId: contactId.data });
  const { data, error } = await supabase
    .from("contacts")
    .delete()
    .eq("id", contactId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id, company_id");
  if (error) {
    if (error.code === "23503") {
      return { ok: false, message: `This ${ctx.words.contact.oneLower} has ${ctx.words.deal.manyLower}. Delete those ${ctx.words.deal.manyLower} or move them to another ${ctx.words.contact.oneLower} first.` };
    }
    return { ok: false, message: friendlyDbError(error, `Couldn't delete the ${ctx.words.contact.oneLower}. Try again.`) };
  }
  if (!data.length) return { ok: false, message: `${ctx.words.contact.one} not found.` };
  await removeStoredFiles(supabase, files);

  revalidateContacts(undefined, data[0].company_id);
  return { ok: true, message: `${ctx.words.contact.one} deleted`, redirectTo: "/contacts" };
}

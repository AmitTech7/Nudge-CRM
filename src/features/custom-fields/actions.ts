"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext, type OrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { listCustomFields } from "./queries";
import {
  customFieldEntities,
  customFieldSchema,
  fieldKeyFrom,
  hasChoices,
  MAX_FIELDS,
  MAX_LIST_FIELDS,
  splitChoices,
  type CustomFieldEntity,
  type CustomFieldInput,
} from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const ADMIN_ONLY = "Only admins can change custom fields.";
const NOT_FOUND = "Field not found. Refresh and try again.";

const entitySchema = z.enum(customFieldEntities.map((e) => e.value) as [CustomFieldEntity, ...CustomFieldEntity[]]);

async function requireAdmin(): Promise<{ ok: true; ctx: OrgContext } | { ok: false; result: ActionResult }> {
  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, result: { ok: false, message: SIGNED_OUT } };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, result: { ok: false, message: ADMIN_ONLY } };
  return { ok: true, ctx };
}

// Fields show up in forms, lists and detail pages everywhere.
const revalidateAll = () => revalidatePath("/", "layout");

const choicesOf = (input: CustomFieldInput) => (hasChoices(input.type) ? splitChoices(input.choices) : []);

const fieldDbError = (error: { code?: string; message?: string }, fallback: string): ActionResult => {
  if (error.code === "23505") return { ok: false, message: INVALID, fieldErrors: { label: ["A field with this name already exists"] } };
  if (error.code === "54000") return { ok: false, message: error.message ?? fallback };
  return { ok: false, message: friendlyDbError(error, fallback) };
};

export async function createCustomField(entity: unknown, input: unknown): Promise<ActionResult> {
  const e = entitySchema.safeParse(entity);
  const parsed = customFieldSchema.safeParse(input);
  if (!e.success) return { ok: false, message: "Choose which records the field is for." };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const auth = await requireAdmin();
  if (!auth.ok) return auth.result;
  const { ctx } = auth;

  const existing = await listCustomFields(ctx.organizationId, e.data);
  if (existing.length >= MAX_FIELDS) return { ok: false, message: `You can add up to ${MAX_FIELDS} fields here.` };
  if (existing.some((f) => f.label.toLowerCase() === parsed.data.label.toLowerCase())) {
    return { ok: false, message: INVALID, fieldErrors: { label: ["A field with this name already exists"] } };
  }
  if (parsed.data.showInList && existing.filter((f) => f.showInList).length >= MAX_LIST_FIELDS) {
    return { ok: false, message: INVALID, fieldErrors: { showInList: [`Up to ${MAX_LIST_FIELDS} fields can be shown in the list`] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("custom_fields").insert({
    organization_id: ctx.organizationId,
    entity: e.data,
    key: fieldKeyFrom(parsed.data.label, new Set(existing.map((f) => f.key))),
    label: parsed.data.label,
    type: parsed.data.type,
    options: choicesOf(parsed.data),
    required: parsed.data.type === "checkbox" ? false : parsed.data.required,
    show_in_list: parsed.data.showInList,
    position: Math.max(-1, ...existing.map((f) => f.position)) + 1,
  });
  if (error) return fieldDbError(error, "Couldn't add the field. Try again.");

  revalidateAll();
  return { ok: true, message: "Field added" };
}

/** Name, choices, required and "show in list" can change; the type can't. */
export async function updateCustomField(id: unknown, input: unknown): Promise<ActionResult> {
  const fieldId = idSchema.safeParse(id);
  const parsed = customFieldSchema.safeParse(input);
  if (!fieldId.success) return { ok: false, message: NOT_FOUND };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const auth = await requireAdmin();
  if (!auth.ok) return auth.result;
  const { ctx } = auth;

  const supabase = await createClient();
  const { data: field } = await supabase
    .from("custom_fields")
    .select("id, entity, type")
    .eq("id", fieldId.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!field) return { ok: false, message: NOT_FOUND };
  if (field.type !== parsed.data.type) {
    return { ok: false, message: INVALID, fieldErrors: { type: ["The type can't be changed. Add a new field instead"] } };
  }

  const others = (await listCustomFields(ctx.organizationId, entitySchema.parse(field.entity))).filter((f) => f.id !== field.id);
  if (others.some((f) => f.label.toLowerCase() === parsed.data.label.toLowerCase())) {
    return { ok: false, message: INVALID, fieldErrors: { label: ["A field with this name already exists"] } };
  }
  if (parsed.data.showInList && others.filter((f) => f.showInList).length >= MAX_LIST_FIELDS) {
    return { ok: false, message: INVALID, fieldErrors: { showInList: [`Up to ${MAX_LIST_FIELDS} fields can be shown in the list`] } };
  }

  const { data, error } = await supabase
    .from("custom_fields")
    .update({
      label: parsed.data.label,
      options: choicesOf(parsed.data),
      required: parsed.data.type === "checkbox" ? false : parsed.data.required,
      show_in_list: parsed.data.showInList,
    })
    .eq("id", field.id)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return fieldDbError(error, "Couldn't save the field. Try again.");
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateAll();
  return { ok: true, message: "Field saved" };
}

/** How many records have a value (shown in the delete confirmation). */
export async function customFieldUsage(id: unknown): Promise<ActionResult<{ count: number }>> {
  const fieldId = idSchema.safeParse(id);
  if (!fieldId.success) return { ok: false, message: NOT_FOUND };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.result.message };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("custom_field_usage", { p_field_id: fieldId.data });
  if (error) return { ok: false, message: "Couldn't check this field. Try again." };
  return { ok: true, message: "", data: { count: typeof data === "number" ? data : 0 } };
}

/** Deletes the field and clears its values on every record. */
export async function deleteCustomField(id: unknown): Promise<ActionResult> {
  const fieldId = idSchema.safeParse(id);
  if (!fieldId.success) return { ok: false, message: NOT_FOUND };
  const auth = await requireAdmin();
  if (!auth.ok) return auth.result;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_custom_field", { p_field_id: fieldId.data });
  if (error) {
    if (error.code === "42501") return { ok: false, message: NOT_FOUND };
    return { ok: false, message: friendlyDbError(error, "Couldn't delete the field. Try again.") };
  }

  revalidateAll();
  return { ok: true, message: "Field deleted" };
}

export async function reorderCustomFields(entity: unknown, fieldIds: unknown): Promise<ActionResult> {
  const e = entitySchema.safeParse(entity);
  const ids = z.array(idSchema).min(1).max(MAX_FIELDS).safeParse(fieldIds);
  if (!e.success || !ids.success) return { ok: false, message: "That order isn't valid. Refresh and try again." };

  const auth = await requireAdmin();
  if (!auth.ok) return auth.result;

  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_custom_fields", {
    p_organization_id: auth.ctx.organizationId,
    p_entity: e.data,
    p_field_ids: ids.data,
  });
  if (error) {
    if (error.code === "22023") return { ok: false, message: "The fields changed meanwhile. Refresh and try again." };
    return { ok: false, message: friendlyDbError(error, "Couldn't save the new order. Try again.") };
  }

  revalidateAll();
  return { ok: true, message: "Order saved" };
}

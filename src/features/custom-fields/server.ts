import type { Json } from "@/types/database";
import type { ActionResult } from "@/types";
import { listCustomFields } from "./queries";
import {
  buildCustomValuesSchema,
  customDataToForm,
  formToCustomData,
  type CustomFieldEntity,
  type CustomFormValues,
} from "./schemas";

type Checked = { ok: true; data?: Record<string, Json> } | { ok: false; result: ActionResult<never> };

/**
 * Server check of a form's custom values against the workspace's fields.
 * `values` undefined → the form had no custom section: `data` is undefined and the record's values stay as they are.
 * `current` = the record's saved custom_data (edit), so choices removed later stay valid on it.
 */
export async function checkCustomValues({
  organizationId,
  entity,
  values,
  current,
}: {
  organizationId: string;
  entity: CustomFieldEntity;
  values: CustomFormValues | undefined;
  current?: Json;
}): Promise<Checked> {
  if (values === undefined) return { ok: true };
  const fields = await listCustomFields(organizationId, entity);
  const schema = buildCustomValuesSchema(fields, customDataToForm(fields, current));
  const picked = Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? (f.type === "checkbox" ? false : f.type === "multi_select" ? [] : "")]));
  const parsed = schema.safeParse(picked);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = `custom.${String(issue.path[0] ?? "")}`;
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return { ok: false, result: { ok: false, message: "Please fix the highlighted fields.", fieldErrors } };
  }
  return { ok: true, data: formToCustomData(fields, parsed.data) };
}

/** The database refused a custom value (SQLSTATE 22023, hint = field key) → a field error, or null if it's another error. */
export function customDbError(error: { code?: string; hint?: string | null } | null): ActionResult<never> | null {
  if (error?.code !== "22023") return null;
  const key = error.hint && /^[a-z][a-z0-9_]{0,39}$/.test(error.hint) ? error.hint : null;
  return {
    ok: false,
    message: "A custom field has an invalid value. Refresh and try again.",
    fieldErrors: key ? { [`custom.${key}`]: ["Check this value"] } : undefined,
  };
}

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { toEntity, toFieldType, type CustomField, type CustomFieldEntity } from "./schemas";

/** Every custom field of the workspace, in order (one query per request). */
export const listAllCustomFields = cache(async (organizationId: string): Promise<CustomField[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("custom_fields")
    .select("id, entity, key, label, type, options, required, show_in_list, position")
    .eq("organization_id", organizationId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(`Could not load custom fields: ${error.message}`);
  return (data ?? []).map((f) => ({
    id: f.id,
    entity: toEntity(f.entity),
    key: f.key,
    label: f.label,
    type: toFieldType(f.type),
    options: f.options ?? [],
    required: f.required,
    showInList: f.show_in_list,
    position: f.position,
  }));
});

/** The custom fields of one record type, in order. */
export async function listCustomFields(organizationId: string, entity: CustomFieldEntity): Promise<CustomField[]> {
  const all = await listAllCustomFields(organizationId);
  return all.filter((f) => f.entity === entity);
}

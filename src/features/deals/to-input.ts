import { customDataToForm, type CustomField } from "@/features/custom-fields/schemas";
import type { Deal } from "./queries";
import type { DealInput } from "./schemas";

/** A loaded deal → the values its edit form starts with. */
export function dealToInput(d: Deal, customFields: CustomField[]): DealInput {
  return {
    title: d.title,
    contactId: d.contact_id,
    companyId: d.company_id,
    stageId: d.stage_id,
    value: d.value == null ? "" : String(d.value),
    expectedCloseDate: d.expected_close_date ?? "",
    ownerId: d.owner_id,
    notes: d.notes ?? "",
    custom: customDataToForm(customFields, d.custom_data),
  };
}

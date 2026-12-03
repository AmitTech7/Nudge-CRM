import type { Deal } from "./queries";
import type { DealInput } from "./schemas";

/** A loaded deal → the values its edit form starts with. */
export function dealToInput(d: Deal): DealInput {
  return {
    title: d.title,
    contactId: d.contact_id,
    companyId: d.company_id,
    stageId: d.stage_id,
    value: d.value == null ? "" : String(d.value),
    expectedCloseDate: d.expected_close_date ?? "",
    ownerId: d.owner_id,
    notes: d.notes ?? "",
  };
}

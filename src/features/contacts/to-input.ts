import { customDataToForm, type CustomField } from "@/features/custom-fields/schemas";
import type { ContactRow } from "./queries";
import { contactSources, type ContactInput } from "./schemas";

type Source = ContactInput["source"];
const isSource = (v: string | null): v is NonNullable<Source> =>
  contactSources.some((s) => s.value === v);

/** DB row → form values. */
export const contactToInput = (c: ContactRow, customFields: CustomField[]): ContactInput => ({
  firstName: c.first_name,
  lastName: c.last_name ?? "",
  email: c.email ?? "",
  phone: c.phone ?? "",
  companyId: c.company_id,
  source: isSource(c.source) ? c.source : null,
  tags: c.tags,
  ownerId: c.owner_id,
  custom: customDataToForm(customFields, c.custom_data),
});

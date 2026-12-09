import { customDataToForm, type CustomField } from "@/features/custom-fields/schemas";
import type { Company } from "./queries";
import type { CompanyInput } from "./schemas";

/** DB row → form values. */
export const companyToInput = (c: Company, customFields: CustomField[]): CompanyInput => ({
  name: c.name,
  website: c.website ?? "",
  email: c.email ?? "",
  phone: c.phone ?? "",
  address: c.address ?? "",
  tags: c.tags,
  ownerId: c.owner_id,
  custom: customDataToForm(customFields, c.custom_data),
});

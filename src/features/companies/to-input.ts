import type { Company } from "./queries";
import type { CompanyInput } from "./schemas";

/** DB row → form values. */
export const companyToInput = (c: Company): CompanyInput => ({
  name: c.name,
  website: c.website ?? "",
  email: c.email ?? "",
  phone: c.phone ?? "",
  address: c.address ?? "",
  tags: c.tags,
  ownerId: c.owner_id,
});

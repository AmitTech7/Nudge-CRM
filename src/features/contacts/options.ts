import { listCompanyOptions } from "@/features/companies/queries";
import { listOrgMembers } from "@/features/organizations/queries";
import type { ContactFormOptions } from "./components/contact-form";

export async function loadOwnerOptions(organizationId: string) {
  const members = await listOrgMembers(organizationId);
  return members.map((m) => ({ value: m.userId, label: m.name }));
}

/** Company + owner pickers for the contact form, loaded in parallel. */
export async function loadContactFormOptions(organizationId: string): Promise<ContactFormOptions> {
  const [companies, owners] = await Promise.all([
    listCompanyOptions(organizationId),
    loadOwnerOptions(organizationId),
  ]);
  return { companies, owners };
}

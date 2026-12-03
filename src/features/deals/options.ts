import type { Option } from "@/components/shared/option-select";
import { listCompanyOptions } from "@/features/companies/queries";
import { loadOwnerOptions } from "@/features/contacts/options";
import { listContactOptions } from "@/features/contacts/queries";
import type { Stage } from "@/features/pipelines/schemas";

export type DealFormOptions = {
  contacts: Option[];
  /** contact id → their company id, to pre-fill the company when a contact is picked. */
  contactCompany: Record<string, string | null>;
  companies: Option[];
  owners: Option[];
  stages: Option[];
  currency: string;
};

/** Pickers for the deal form, loaded in parallel. */
export async function loadDealFormOptions(
  organizationId: string,
  stages: Stage[],
  currency: string
): Promise<DealFormOptions> {
  const [contacts, companies, owners] = await Promise.all([
    listContactOptions(organizationId),
    listCompanyOptions(organizationId),
    loadOwnerOptions(organizationId),
  ]);
  return {
    contacts: contacts.map((c) => ({ value: c.id, label: c.full_name })),
    contactCompany: Object.fromEntries(contacts.map((c) => [c.id, c.company_id])),
    companies,
    owners,
    stages: stages.map((s) => ({ value: s.id, label: s.name })),
    currency,
  };
}

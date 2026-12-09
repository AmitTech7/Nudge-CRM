import type { Option } from "@/components/shared/option-select";
import { loadOwnerOptions } from "@/features/contacts/options";
import { listCustomFields } from "@/features/custom-fields/queries";
import type { CustomField } from "@/features/custom-fields/schemas";

export type CompanyFormOptions = { owners: Option[]; customFields: CustomField[]; currency: string };

/** Owner picker + the workspace's company fields, loaded in parallel. */
export async function loadCompanyFormOptions(organizationId: string, currency: string): Promise<CompanyFormOptions> {
  const [owners, customFields] = await Promise.all([loadOwnerOptions(organizationId), listCustomFields(organizationId, "company")]);
  return { owners, customFields, currency };
}

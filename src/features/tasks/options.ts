import { cache } from "react";
import type { Option } from "@/components/shared/option-select";
import { loadOwnerOptions } from "@/features/contacts/options";
import { listContactOptions } from "@/features/contacts/queries";
import { listOpenDealOptions } from "@/features/deals/queries";

export type TaskFormOptions = {
  owners: Option[];
  contacts: Option[];
  deals: Option[];
  /** deal id → its contact id, to fill the contact when a deal is picked. */
  dealContact: Record<string, string>;
  /** Defaults for new tasks. */
  currentUserId: string;
  today: string;
};

/** Pickers for the task form, loaded in parallel. Cached per request (the booking form uses the same). */
export const loadTaskFormOptions = cache(async (organizationId: string, currentUserId: string, today: string): Promise<TaskFormOptions> => {
  const [owners, contacts, deals] = await Promise.all([
    loadOwnerOptions(organizationId),
    listContactOptions(organizationId),
    listOpenDealOptions(organizationId),
  ]);
  return {
    owners,
    contacts: contacts.map((c) => ({ value: c.id, label: c.full_name })),
    deals: deals.map((d) => ({ value: d.id, label: d.contact ? `${d.title} — ${d.contact.full_name}` : d.title })),
    dealContact: Object.fromEntries(deals.map((d) => [d.id, d.contact_id])),
    currentUserId,
    today,
  };
});

import { ContactInfoCell, LinkCell, OptionalLinkCell, OwnerCell, ownerMap } from "@/components/shared/data-table/cells";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { PaginationProps } from "@/components/shared/pagination";
import { TagBadges } from "@/components/shared/tag-badges";
import type { Permissions } from "@/lib/permissions";
import { getWords } from "@/features/organizations/queries";
import { customFieldColumns } from "@/features/custom-fields/components/custom-field-columns";
import type { ContactRow } from "../queries";
import { contactToInput } from "../to-input";
import { ContactActions } from "./contact-actions";
import type { ContactFormOptions } from "./contact-form";

export async function ContactsTable({
  rows,
  options,
  permissions,
  pagination,
  empty,
  hideCompany = false,
}: {
  rows: ContactRow[];
  options: ContactFormOptions;
  permissions: Permissions;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
  hideCompany?: boolean;
}) {
  const owners = ownerMap(options.owners);
  const w = await getWords();

  const columns: Column<ContactRow>[] = [
    { id: "name", header: "Name", cell: (c) => <LinkCell href={`/contacts/${c.id}`} label={c.full_name} /> },
    ...(hideCompany
      ? []
      : [{
          id: "company",
          header: w.company.one,
          hideBelow: "md",
          cell: (c) => <OptionalLinkCell href={c.company ? `/companies/${c.company.id}` : null} label={c.company?.name} />,
        } satisfies Column<ContactRow>]),
    { id: "contact", header: "Email / phone", hideBelow: "sm", cell: (c) => <ContactInfoCell email={c.email} phone={c.phone} /> },
    ...customFieldColumns<ContactRow>(options.customFields, options.currency, (c) => c.custom_data),
    { id: "tags", header: "Tags", hideBelow: "lg", cell: (c) => <TagBadges tags={c.tags} filterHref="/contacts" /> },
    { id: "owner", header: "Owner", hideBelow: "lg", cell: (c) => <OwnerCell ownerId={c.owner_id} owners={owners} /> },
  ];

  return (
    <DataTable
      caption={w.contact.many}
      columns={columns}
      rows={rows}
      rowKey={(c) => c.id}
      actions={(c) => (
        <ContactActions
          contact={{ id: c.id, name: c.full_name, values: contactToInput(c, options.customFields) }}
          options={options}
          permissions={permissions}
        />
      )}
      pagination={pagination}
      empty={empty}
    />
  );
}

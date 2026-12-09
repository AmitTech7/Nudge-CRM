import { ContactInfoCell, LinkCell, OwnerCell, ownerMap } from "@/components/shared/data-table/cells";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { PaginationProps } from "@/components/shared/pagination";
import { TagBadges } from "@/components/shared/tag-badges";
import type { Permissions } from "@/lib/permissions";
import { getWords } from "@/features/organizations/queries";
import type { Company } from "../queries";
import { companyToInput } from "../to-input";
import { customFieldColumns } from "@/features/custom-fields/components/custom-field-columns";
import type { CompanyFormOptions } from "../options";
import { CompanyActions } from "./company-actions";

export async function CompaniesTable({
  rows,
  options,
  permissions,
  pagination,
  empty,
}: {
  rows: Company[];
  options: CompanyFormOptions;
  permissions: Permissions;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
}) {
  const owners = ownerMap(options.owners);
  const w = await getWords();

  const columns: Column<Company>[] = [
    { id: "name", header: w.company.one, cell: (c) => <LinkCell href={`/companies/${c.id}`} label={c.name} sub={c.website} /> },
    { id: "contact", header: "Contact info", hideBelow: "md", cell: (c) => <ContactInfoCell email={c.email} phone={c.phone} /> },
    ...customFieldColumns<Company>(options.customFields, options.currency, (c) => c.custom_data),
    { id: "tags", header: "Tags", hideBelow: "lg", cell: (c) => <TagBadges tags={c.tags} filterHref="/companies" /> },
    { id: "owner", header: "Owner", hideBelow: "sm", cell: (c) => <OwnerCell ownerId={c.owner_id} owners={owners} /> },
  ];

  return (
    <DataTable
      caption={w.company.many}
      columns={columns}
      rows={rows}
      rowKey={(c) => c.id}
      actions={(c) => (
        <CompanyActions
          company={{ id: c.id, name: c.name, values: companyToInput(c, options.customFields) }}
          options={options}
          permissions={permissions}
        />
      )}
      pagination={pagination}
      empty={empty}
    />
  );
}

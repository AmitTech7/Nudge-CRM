import { ContactInfoCell, LinkCell, OwnerCell, ownerMap } from "@/components/shared/data-table/cells";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { Option } from "@/components/shared/option-select";
import type { PaginationProps } from "@/components/shared/pagination";
import { TagBadges } from "@/components/shared/tag-badges";
import type { Permissions } from "@/lib/permissions";
import type { Company } from "../queries";
import { companyToInput } from "../to-input";
import { CompanyActions } from "./company-actions";

export function CompaniesTable({
  rows,
  ownerOptions,
  permissions,
  pagination,
  empty,
}: {
  rows: Company[];
  ownerOptions: Option[];
  permissions: Permissions;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
}) {
  const owners = ownerMap(ownerOptions);

  const columns: Column<Company>[] = [
    { id: "name", header: "Company", cell: (c) => <LinkCell href={`/companies/${c.id}`} label={c.name} sub={c.website} /> },
    { id: "contact", header: "Contact info", hideBelow: "md", cell: (c) => <ContactInfoCell email={c.email} phone={c.phone} /> },
    { id: "tags", header: "Tags", hideBelow: "lg", cell: (c) => <TagBadges tags={c.tags} filterHref="/companies" /> },
    { id: "owner", header: "Owner", hideBelow: "sm", cell: (c) => <OwnerCell ownerId={c.owner_id} owners={owners} /> },
  ];

  return (
    <DataTable
      caption="Companies"
      columns={columns}
      rows={rows}
      rowKey={(c) => c.id}
      actions={(c) => (
        <CompanyActions
          company={{ id: c.id, name: c.name, values: companyToInput(c) }}
          ownerOptions={ownerOptions}
          permissions={permissions}
        />
      )}
      pagination={pagination}
      empty={empty}
    />
  );
}

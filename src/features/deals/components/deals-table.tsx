import { DateCell, LinkCell, MoneyCell, Muted, OptionalLinkCell } from "@/components/shared/data-table/cells";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { PaginationProps } from "@/components/shared/pagination";
import { StageBadge } from "@/features/pipelines/components/stage-badge";
import type { Permissions } from "@/lib/permissions";
import type { DealFormOptions } from "../options";
import type { Deal } from "../queries";
import { dealToInput } from "../to-input";
import { customFieldColumns } from "@/features/custom-fields/components/custom-field-columns";
import { DealActions } from "./deal-actions";
import { getWords } from "@/features/organizations/queries";

/** Deals list for contact / company pages (the board lives on /deals). */
export async function DealsTable({
  rows,
  options,
  permissions,
  pagination,
  empty,
  showContact = false,
}: {
  rows: Deal[];
  options: DealFormOptions;
  permissions: Permissions;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
  showContact?: boolean;
}) {
  const w = await getWords();
  const columns: Column<Deal>[] = [
    { id: "title", header: w.deal.one, cell: (d) => <LinkCell href={`/deals/${d.id}`} label={d.title} /> },
    ...(showContact
      ? [{
          id: "contact",
          header: w.contact.one,
          hideBelow: "md",
          cell: (d) => <OptionalLinkCell href={d.contact ? `/contacts/${d.contact.id}` : null} label={d.contact?.full_name} />,
        } satisfies Column<Deal>]
      : []),
    { id: "stage", header: "Stage", cell: (d) => (d.stage ? <StageBadge name={d.stage.name} color={d.stage.color} /> : <Muted />) },
    { id: "value", header: "Value", align: "right", hideBelow: "sm", cell: (d) => <MoneyCell value={d.value} currency={options.currency} /> },
    ...customFieldColumns<Deal>(options.customFields, options.currency, (d) => d.custom_data),
    {
      id: "date",
      header: "Date",
      hideBelow: "lg",
      cell: (d) => (d.closed_at ? <DateCell value={d.closed_at} prefix="Closed" /> : <DateCell value={d.created_at} prefix="Added" />),
    },
  ];

  return (
    <DataTable
      caption={w.deal.many}
      columns={columns}
      rows={rows}
      rowKey={(d) => d.id}
      actions={(d) => (
        <DealActions deal={{ id: d.id, title: d.title, values: dealToInput(d, options.customFields) }} options={options} permissions={permissions} />
      )}
      pagination={pagination}
      empty={empty}
    />
  );
}

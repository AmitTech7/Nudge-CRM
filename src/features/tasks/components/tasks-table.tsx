import { OwnerCell, ownerMap } from "@/components/shared/data-table/cells";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { PaginationProps } from "@/components/shared/pagination";
import type { Permissions } from "@/lib/permissions";
import type { TaskFormOptions } from "../options";
import type { Task } from "../queries";
import { taskToInput } from "../to-input";
import { CompleteToggle } from "./complete-toggle";
import { TaskActions } from "./task-actions";
import { DueCell, RelatedCell, TaskTitleCell } from "./task-cells";

/** Tasks list for /tasks and the deal / contact pages. */
export function TasksTable({
  rows,
  options,
  permissions,
  pagination,
  empty,
  hideRelated = false,
}: {
  rows: Task[];
  options: TaskFormOptions;
  permissions: Permissions;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
  /** On a deal page the deal link is redundant. */
  hideRelated?: boolean;
}) {
  const owners = ownerMap(options.owners);
  const related: Column<Task>[] = hideRelated
    ? []
    : [{ id: "related", header: "Related to", hideBelow: "md", cell: (t) => <RelatedCell task={t} /> }];

  const columns: Column<Task>[] = [
    {
      id: "done",
      header: "Done",
      className: "w-12",
      cell: (t) => <CompleteToggle taskId={t.id} title={t.title} done={Boolean(t.completed_at)} disabled={!permissions.canEdit} />,
    },
    { id: "task", header: "Task", className: "min-w-56", cell: (t) => <TaskTitleCell task={t} /> },
    { id: "due", header: "Due", cell: (t) => <DueCell task={t} today={options.today} /> },
    ...related,
    { id: "assignee", header: "Assigned to", hideBelow: "lg", cell: (t) => <OwnerCell ownerId={t.assignee_id} owners={owners} /> },
  ];

  return (
    <DataTable
      caption="Tasks"
      columns={columns}
      rows={rows}
      rowKey={(t) => t.id}
      actions={(t) => (
        <TaskActions
          task={{ id: t.id, title: t.title, done: Boolean(t.completed_at), values: taskToInput(t) }}
          options={options}
          permissions={permissions}
        />
      )}
      pagination={pagination}
      empty={empty}
    />
  );
}

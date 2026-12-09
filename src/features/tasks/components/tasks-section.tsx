import { ListChecks } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import type { Permissions } from "@/lib/permissions";
import { loadTaskFormOptions } from "../options";
import { listTasksFor } from "../queries";
import type { TaskInput } from "../schemas";
import { AddTaskButton } from "./task-actions";
import { TasksTable } from "./tasks-table";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";

/**
 * "Tasks" block on a deal or contact page: paginated table (`?tasksPage=`)
 * and "Add task" pre-filled with the deal / contact.
 */
export async function TasksSection({
  link,
  defaults,
  scope,
  permissions,
  pathname,
  page,
  params = {},
  emptyDescription,
}: {
  link: { dealId: string } | { contactId: string };
  defaults: Partial<TaskInput>;
  scope: { organizationId: string; userId: string; today: string };
  permissions: Permissions;
  pathname: string;
  page: number;
  /** Other URL params to keep when paging (e.g. `dealsPage`). */
  params?: Record<string, string | undefined>;
  emptyDescription: string;
}) {
  const [tasks, options] = await Promise.all([
    listTasksFor(link, page),
    loadTaskFormOptions(scope.organizationId, scope.userId, scope.today),
  ]);
  const add = (label?: string, variant?: "outline") =>
    permissions.canCreate ? <AddTaskButton options={options} defaults={defaults} label={label ?? "Add task"} variant={variant} /> : undefined;

  return (
    <PendingRegion>
      <section className="space-y-4" aria-labelledby="tasks-section">
        <SectionHeader id="tasks-section" title="Tasks" action={tasks.total ? add(undefined, "outline") : undefined} />
        <PendingContent fallback={<TableSkeleton rows={3} />}>
          <TasksTable
            rows={tasks.rows}
            options={options}
            permissions={permissions}
            hideRelated={"dealId" in link}
            pagination={{ pathname, params, page: tasks.page, total: tasks.total, pageParam: "tasksPage", noun: "tasks" }}
            empty={<EmptyState icon={ListChecks} title="No tasks yet" description={emptyDescription} action={add("Add a task")} />}
          />
        </PendingContent>
      </section>
    </PendingRegion>
  );
}

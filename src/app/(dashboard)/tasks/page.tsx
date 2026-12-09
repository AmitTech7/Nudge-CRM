import { Suspense } from "react";
import type { Metadata } from "next";
import { PendingLink } from "@/components/shared/pending/pending-link";
import { CalendarCheck, CalendarClock, CheckCheck, PartyPopper, SearchX } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSkeleton } from "@/components/shared/list-skeleton";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { OwnerFilter } from "@/components/shared/owner-filter";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireOrganization } from "@/features/organizations/queries";
import { AddTaskButton } from "@/features/tasks/components/task-actions";
import { TaskViewTabs } from "@/features/tasks/components/task-view-tabs";
import { TasksTable } from "@/features/tasks/components/tasks-table";
import { loadTaskFormOptions } from "@/features/tasks/options";
import { countTasks, listTasks, parseTaskFilters } from "@/features/tasks/queries";
import type { TaskView } from "@/features/tasks/schemas";
import { parsePage } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { getUserToday } from "@/lib/user-today";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";

export const metadata: Metadata = { title: "Tasks" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function TasksPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ListSkeleton title="Tasks" />}>
      <Tasks searchParams={searchParams} />
    </Suspense>
  );
}

const emptyCopy: Record<TaskView, { icon: typeof PartyPopper; title: string; description: string }> = {
  overdue: { icon: CheckCheck, title: "Nothing overdue", description: "Nice — every task is on time." },
  today: { icon: PartyPopper, title: "You're all caught up 🎉", description: "No tasks due today. Add one, or check what's coming up." },
  upcoming: { icon: CalendarClock, title: "Nothing planned yet", description: "Tasks due after today show up here." },
  done: { icon: CalendarCheck, title: "No finished tasks yet", description: "Tick a task to mark it done and it moves here." },
};

async function Tasks({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const filters = parseTaskFilters(sp);
  const page = parsePage(sp);
  const [{ user, organization, role }, today] = await Promise.all([requireOrganization(), getUserToday()]);
  const scope = { organizationId: organization.id, userId: user.id, today };
  const permissions = permissionsFor(role, "tasks");

  const [tasks, counts, options] = await Promise.all([
    listTasks(scope, filters, page),
    countTasks(scope, filters),
    loadTaskFormOptions(organization.id, user.id, today),
  ]);

  const params = { view: filters.view === "today" ? undefined : filters.view, assignee: filters.assignee || undefined, q: filters.q || undefined };
  const searching = Boolean(filters.q);
  const empty = emptyCopy[filters.view];

  return (
    <PendingRegion>
      <div className="space-y-6">
        <PageHeader
          title="Tasks"
          description="Calls, visits and follow-ups — so nobody slips through the cracks."
          action={permissions.canCreate ? <AddTaskButton options={options} /> : null}
        />

        <ListToolbar
          searchPlaceholder="Search tasks"
          filters={
            <OwnerFilter
              param="assignee"
              noneLabel="Assigned to me"
              label="Filter by assignee"
              options={[{ value: "all", label: "Everyone" }, ...options.owners.filter((o) => o.value !== user.id)]}
            />
          }
          clearHref={searching || filters.assignee ? (filters.view === "today" ? "/tasks" : `/tasks?view=${filters.view}`) : null}
        />

        <TaskViewTabs current={filters.view} counts={counts} params={{ assignee: params.assignee, q: params.q }} />

        <PendingContent fallback={<TableSkeleton />}>
          <TasksTable
            rows={tasks.rows}
            options={options}
            permissions={permissions}
            pagination={{ pathname: "/tasks", params, page: tasks.page, total: tasks.total, noun: "tasks" }}
            empty={
              searching ? (
                <EmptyState
                  icon={SearchX}
                  title="No tasks match"
                  description="Try a different search."
                  action={<PendingLink href="/tasks" className={buttonVariants({ variant: "outline", size: "lg" })}>Clear search</PendingLink>}
                />
              ) : (
                <EmptyState
                  icon={empty.icon}
                  title={empty.title}
                  description={empty.description}
                  action={permissions.canCreate && filters.view !== "done" ? <AddTaskButton options={options} label="Add a task" /> : undefined}
                />
              )
            }
          />
        </PendingContent>
      </div>
    </PendingRegion>
  );
}

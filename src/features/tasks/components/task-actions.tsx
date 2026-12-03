"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { deleteTask } from "../actions";
import type { TaskFormOptions } from "../options";
import { emptyTask, type TaskInput } from "../schemas";
import { SnoozeMenu } from "./snooze-menu";
import { TaskForm } from "./task-form";

/** "+ New task" button. `defaults` pre-fills fields (e.g. the deal on a deal page). Due today, assigned to me. */
export function AddTaskButton({
  options,
  defaults,
  label = "New task",
  variant = "default",
}: {
  options: TaskFormOptions;
  defaults?: Partial<TaskInput>;
  label?: string;
  variant?: "default" | "outline";
}) {
  const initial: TaskInput = { ...emptyTask(options.today, options.currentUserId), ...defaults };
  return (
    <CreateButton
      label={label}
      variant={variant}
      title="New task"
      description="Something to do, with a date so Nudge can remind you."
      renderForm={(close) => <TaskForm options={options} defaultValues={initial} onDone={close} />}
    />
  );
}

/** Snooze (open tasks), edit and delete for one task. */
export function TaskActions({
  task,
  options,
  permissions,
}: {
  task: { id: string; title: string; done: boolean; values: TaskInput };
  options: TaskFormOptions;
  permissions: Permissions;
}) {
  return (
    <EntityActions
      name={task.title}
      editTitle="Edit task"
      renderEditForm={(close) => <TaskForm taskId={task.id} defaultValues={task.values} options={options} onDone={close} />}
      onDelete={() => deleteTask(task.id)}
      deleteDescription="This task will be permanently removed."
      permissions={permissions}
      extra={!task.done && permissions.canEdit ? <SnoozeMenu taskId={task.id} title={task.title} /> : null}
    />
  );
}

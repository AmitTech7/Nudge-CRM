import type { Task } from "./queries";
import type { TaskInput } from "./schemas";

/** A loaded task → the values its edit form starts with. */
export function taskToInput(t: Task): TaskInput {
  return {
    title: t.title,
    type: t.type,
    priority: t.priority,
    dueDate: t.due_date,
    dueTime: t.due_time ? t.due_time.slice(0, 5) : "",
    assigneeId: t.assignee_id,
    dealId: t.deal_id,
    contactId: t.contact_id,
    notes: t.notes ?? "",
  };
}

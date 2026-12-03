import Link from "next/link";
import { BellRing, CircleDot, Mail, MapPin, Phone, Users, type LucideIcon } from "lucide-react";
import { Muted } from "@/components/shared/data-table/cells";
import { formatTime, relativeDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Task } from "../queries";
import { taskTypeLabel, type TaskType } from "../schemas";

const typeIcon: Record<TaskType, LucideIcon> = {
  follow_up: BellRing,
  call: Phone,
  email: Mail,
  meeting: Users,
  visit: MapPin,
  other: CircleDot,
};

/** Title with type icon, priority and an "Auto" tag for automatic follow-ups. */
export function TaskTitleCell({ task }: { task: Task }) {
  const Icon = typeIcon[task.type];
  const done = Boolean(task.completed_at);
  return (
    <div className="flex min-w-0 items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label={taskTypeLabel(task.type)} />
      <div className="min-w-0">
        <p className={cn("font-medium whitespace-normal", done && "text-muted-foreground line-through")}>{task.title}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {task.priority === "high" ? (
            <span className="rounded-full bg-destructive/10 px-1.5 py-px text-[0.7rem] font-medium text-destructive">High priority</span>
          ) : null}
          {task.priority === "low" ? (
            <span className="rounded-full bg-muted px-1.5 py-px text-[0.7rem] text-muted-foreground">Low priority</span>
          ) : null}
          {task.source === "auto" ? (
            <span
              className="rounded-full bg-primary/10 px-1.5 py-px text-[0.7rem] font-medium text-primary"
              title="Created automatically when the deal changed stage"
            >
              Auto
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** "Today · 2:30 PM", red when overdue. */
export function DueCell({ task, today }: { task: Task; today: string }) {
  const done = Boolean(task.completed_at);
  const overdue = !done && task.due_date < today;
  return (
    <span className={cn("text-sm", overdue && "font-medium text-destructive", done && "text-muted-foreground")}>
      {relativeDay(task.due_date, today)}
      {task.due_time ? ` · ${formatTime(task.due_time)}` : ""}
      {overdue ? <span className="sr-only"> (overdue)</span> : null}
    </span>
  );
}

/** Links to the task's deal and contact. */
export function RelatedCell({ task }: { task: Task }) {
  if (!task.deal && !task.contact) return <Muted />;
  return (
    <div className="grid text-sm">
      {task.deal ? (
        <Link href={`/deals/${task.deal.id}`} className="truncate hover:text-primary hover:underline">
          {task.deal.title}
        </Link>
      ) : null}
      {task.contact ? (
        <Link href={`/contacts/${task.contact.id}`} className="truncate text-muted-foreground hover:text-primary hover:underline">
          {task.contact.full_name}
        </Link>
      ) : null}
    </div>
  );
}

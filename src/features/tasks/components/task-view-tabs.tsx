import { PendingLink } from "@/components/shared/pending/pending-link";
import { cn } from "@/lib/utils";
import { taskViews, type TaskView } from "../schemas";

/** Overdue · Today · Upcoming · Done tabs (links that keep the other filters). */
export function TaskViewTabs({
  current,
  counts,
  params,
}: {
  current: TaskView;
  counts: Partial<Record<TaskView, number>>;
  params: Record<string, string | undefined>;
}) {
  const href = (view: TaskView) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
    if (view !== "today") qs.set("view", view);
    const s = qs.toString();
    return s ? `/tasks?${s}` : "/tasks";
  };

  return (
    <nav aria-label="Task views" className="flex gap-1 overflow-x-auto border-b">
      {taskViews.map(({ value, label }) => {
        const active = value === current;
        const count = counts[value];
        return (
          <PendingLink
            key={value}
            href={href(value)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
            {count === undefined ? null : (
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  value === "overdue" && count > 0 ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
                )}
              >
                {count}
              </span>
            )}
          </PendingLink>
        );
      })}
    </nav>
  );
}

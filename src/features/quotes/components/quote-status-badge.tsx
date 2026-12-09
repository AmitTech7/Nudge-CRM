import { cn } from "@/lib/utils";
import { displayStatusLabel, type QuoteDisplayStatus } from "../schemas";

const statusClass: Record<QuoteDisplayStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-primary/10 text-primary",
  accepted: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  declined: "bg-muted text-muted-foreground line-through",
  expired: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
};

export function QuoteStatusBadge({ status }: { status: QuoteDisplayStatus }) {
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", statusClass[status])}>
      {displayStatusLabel(status)}
    </span>
  );
}

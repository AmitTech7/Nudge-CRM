import { cn } from "@/lib/utils";
import { paymentStatusLabel, type PaymentStatus } from "../schemas";

const statusClass: Record<PaymentStatus, string> = {
  unpaid: "bg-muted text-muted-foreground",
  partly_paid: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
};

export function PaymentStatusBadge({ status, overdue = false }: { status: PaymentStatus; overdue?: boolean }) {
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", overdue ? "bg-destructive/10 text-destructive" : statusClass[status])}>
      {overdue ? "Overdue" : paymentStatusLabel[status]}
    </span>
  );
}

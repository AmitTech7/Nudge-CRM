import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** One headline number. The whole tile links to the page with the details. */
export function StatTile({
  label,
  value,
  note,
  noteTone = "muted",
  icon: Icon,
  href,
}: {
  label: string;
  value: string;
  note?: string;
  /** "alert" = needs attention (e.g. overdue): red text with a dot, never colour alone. */
  noteTone?: "muted" | "alert";
  icon: LucideIcon;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group grid gap-2 rounded-xl border bg-card p-4 text-card-foreground shadow-xs transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        {label}
        <Icon className="size-4 transition-colors group-hover:text-primary" aria-hidden />
      </span>
      <span className="text-3xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span className={cn("min-h-5 text-xs", noteTone === "alert" ? "font-medium text-destructive" : "text-muted-foreground")}>
        {noteTone === "alert" ? <span aria-hidden>● </span> : null}
        {note}
      </span>
    </Link>
  );
}

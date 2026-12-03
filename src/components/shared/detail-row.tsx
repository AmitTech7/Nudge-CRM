import type { LucideIcon } from "lucide-react";

/** One icon + value line in a detail card. Shows "No <label>" when the value is empty. Use inside a <dl>. */
export function DetailRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-0 wrap-break-word">{children || <span className="text-muted-foreground">No {label.toLowerCase()}</span>}</dd>
    </div>
  );
}

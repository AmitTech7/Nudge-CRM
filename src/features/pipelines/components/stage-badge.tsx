import { cn } from "@/lib/utils";
import type { StageColor } from "../schemas";
import { stageBadgeClass, stageDotClass } from "../stage-colors";

export function StageBadge({ name, color, className }: { name: string; color: StageColor; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        stageBadgeClass[color],
        className
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", stageDotClass[color])} aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  );
}

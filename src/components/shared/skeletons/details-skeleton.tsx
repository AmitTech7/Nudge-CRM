import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for a Details card's icon + value lines. */
export function DetailsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="grid gap-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-2">
          <Skeleton className="size-4 shrink-0 rounded" />
          <Skeleton className={i % 3 === 0 ? "h-4 w-3/4" : "h-4 w-1/2"} />
        </div>
      ))}
    </div>
  );
}

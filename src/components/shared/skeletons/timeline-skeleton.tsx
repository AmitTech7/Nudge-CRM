import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for a timeline: icon circles with one or two lines each. */
export function TimelineSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-5" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="grid flex-1 gap-2 pt-1">
            <Skeleton className="h-3 w-40" />
            <Skeleton className={i % 2 ? "h-4 w-1/2" : "h-4 w-3/4"} />
          </div>
        </div>
      ))}
    </div>
  );
}

import { Skeleton } from "@/components/ui/skeleton";

/** Loading state for the deals board: header + a few columns of cards. */
export function BoardSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading deals">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Deals</h1>
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-10 w-28" />
      </div>
      <div className="flex gap-4 overflow-hidden">
        {[3, 2, 2, 1].map((cards, i) => (
          <div key={i} className="grid w-72 shrink-0 content-start gap-2 rounded-xl border bg-muted/40 p-3">
            <Skeleton className="h-5 w-32" />
            {Array.from({ length: cards }, (_, j) => (
              <Skeleton key={j} className="h-24 w-full rounded-lg" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

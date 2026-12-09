import { Skeleton } from "@/components/ui/skeleton";

/** Same shape as the summary: 4 tiles, pipeline + money cards. */
export function DashboardSummarySkeleton() {
  return (
    <div className="grid gap-6" aria-hidden>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="grid gap-3 rounded-xl border p-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid gap-4 rounded-xl border p-6">
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="grid gap-1.5">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-2.5 w-full" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 rounded-xl border p-6">
          <Skeleton className="h-5 w-24" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </div>
  );
}

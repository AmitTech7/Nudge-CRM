import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for the calendar page: header, toolbar and grid. */
export function CalendarSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading calendar">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-10 w-28" />
      </div>
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-9 w-56" />
      </div>
      <Skeleton className="h-112 w-full rounded-xl" />
    </div>
  );
}

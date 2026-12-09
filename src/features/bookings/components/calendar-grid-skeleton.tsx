import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for the week time grid. */
export function WeekGridSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card" aria-hidden>
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b">
        <div />
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="border-l px-2 py-2.5">
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>
      <div className="grid h-[28rem] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
        <div />
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="relative border-l">
            {i % 2 === 0 ? <Skeleton className="absolute inset-x-1 top-16 h-14 rounded-md" /> : null}
            {i % 3 === 1 ? <Skeleton className="absolute inset-x-1 top-48 h-20 rounded-md" /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Placeholder for the month grid. */
export function MonthGridSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card" aria-hidden>
      <div className="grid grid-cols-7 border-b bg-muted/40">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="px-2 py-2.5">
            <Skeleton className="h-3 w-8" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: 42 }, (_, i) => (
          <div key={i} className="grid min-h-28 content-start gap-1.5 border-r border-b p-1.5">
            <Skeleton className="size-6 rounded-full" />
            {i % 4 === 1 ? <Skeleton className="h-4 w-full rounded-md" /> : null}
            {i % 6 === 3 ? <Skeleton className="h-4 w-full rounded-md" /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Placeholder for the phone agenda. */
export function AgendaSkeleton() {
  return (
    <div className="grid gap-3" aria-hidden>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="grid gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
      ))}
    </div>
  );
}

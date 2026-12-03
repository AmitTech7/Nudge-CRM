import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for a list page: header, toolbar and table. */
export function ListSkeleton({ title }: { title: string }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={`Loading ${title.toLowerCase()}`}>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <Skeleton className="h-10 w-full max-w-xs" />
      <TableSkeleton />
    </div>
  );
}

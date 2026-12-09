import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Placeholder for a list page: header, toolbar and table.
 * Leave `title` out on pages named with the workspace's own words (contacts, companies, deals):
 * a grey bar shows instead of a default word that would then change.
 */
export function ListSkeleton({ title }: { title?: string }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={title ? `Loading ${title.toLowerCase()}` : "Loading"}>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          {title ? <h1 className="text-2xl font-semibold tracking-tight">{title}</h1> : <Skeleton className="h-8 w-40" />}
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <Skeleton className="h-10 w-full max-w-xs" />
      <TableSkeleton />
    </div>
  );
}

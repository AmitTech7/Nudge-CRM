import { Pagination, type PaginationProps } from "@/components/shared/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type Column<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Hide the column below this breakpoint (keeps tables readable on phones). */
  hideBelow?: "sm" | "md" | "lg";
  align?: "left" | "right";
  className?: string;
};

// Full class strings so Tailwind sees them.
const hideClass = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell" } as const;

/**
 * The table for every list in the app: columns are data, not markup.
 * - `actions(row)` adds a right-aligned "Actions" column (pass permission-aware controls).
 * - `empty` is shown instead of the table when there are no rows.
 * - `pagination` renders the shared pager underneath.
 * Server Component: `cell` functions run on the server; interactive bits are client leaf components.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  actions,
  caption,
  empty,
  pagination,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  actions?: (row: T) => React.ReactNode;
  /** Screen-reader description of the table, e.g. "Contacts". */
  caption: string;
  empty?: React.ReactNode;
  pagination?: PaginationProps;
}) {
  if (!rows.length) return <>{empty ?? null}</>;

  const colClass = (c: Column<T>) => cn(c.hideBelow && hideClass[c.hideBelow], c.align === "right" && "text-right", c.className);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              {columns.map((c) => (
                <TableHead key={c.id} className={cn("px-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase", colClass(c))}>
                  {c.header}
                </TableHead>
              ))}
              {actions ? (
                <TableHead className="w-24 px-4 text-right text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Actions
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((c) => (
                  <TableCell key={c.id} className={cn("px-4 py-3", colClass(c))}>
                    {c.cell(row)}
                  </TableCell>
                ))}
                {actions ? <TableCell className="px-4 py-2 text-right">{actions(row)}</TableCell> : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {pagination ? <Pagination {...pagination} /> : null}
    </div>
  );
}

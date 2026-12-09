import { PendingLink } from "@/components/shared/pending/pending-link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PAGE_SIZE } from "@/lib/list-params";
import { cn } from "@/lib/utils";

export type PaginationProps = {
  pathname: string;
  /** Current URL params to keep (search, filters, other lists' pages). */
  params: Record<string, string | undefined>;
  page: number;
  total: number;
  /** URL param for this list's page — change it when a page has two lists. */
  pageParam?: string;
  /** Noun for the count, e.g. "contacts". */
  noun?: string;
};

/** Page numbers to show: first, last, and a window around the current page, with gaps as null. */
function pageWindow(page: number, pageCount: number): (number | null)[] {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (page >= pageCount - 2) [pageCount - 3, pageCount - 2, pageCount - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

/**
 * "Showing 11–20 of 45 records" + Previous · 1 2 3 … · Next.
 * Links keep the other URL params. Shown whenever there's at least one record.
 */
export function Pagination({ pathname, params, page, total, pageParam = "page", noun = "records" }: PaginationProps) {
  if (total <= 0) return null;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const from = (current - 1) * PAGE_SIZE + 1;
  const to = Math.min(current * PAGE_SIZE, total);

  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== pageParam) qs.set(k, v);
    if (p > 1) qs.set(pageParam, String(p));
    const s = qs.toString();
    return s ? `${pathname}?${s}` : pathname;
  };

  const base = buttonVariants({ variant: "outline", size: "lg" });
  const disabled = "pointer-events-none opacity-50";

  return (
    <nav aria-label="Pagination" className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground" aria-live="polite">
        Showing <span className="font-medium text-foreground tabular-nums">{from}–{to}</span> of{" "}
        <span className="font-medium text-foreground tabular-nums">{total}</span> {noun}
      </p>
      {pageCount > 1 ? (
        <div className="flex flex-wrap items-center gap-1">
          <PendingLink
            href={href(current - 1)}
            aria-disabled={current <= 1}
            tabIndex={current <= 1 ? -1 : undefined}
            className={cn(base, current <= 1 && disabled)}
            scroll={false}
          >
            <ChevronLeft /> Previous
          </PendingLink>
          {pageWindow(current, pageCount).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>…</span>
            ) : (
              <PendingLink
                key={p}
                href={href(p)}
                aria-label={`Page ${p}`}
                aria-current={p === current ? "page" : undefined}
                className={cn(
                  buttonVariants({ variant: p === current ? "default" : "ghost", size: "lg" }),
                  "min-w-9 justify-center tabular-nums"
                )}
                scroll={false}
              >
                {p}
              </PendingLink>
            )
          )}
          <PendingLink
            href={href(current + 1)}
            aria-disabled={current >= pageCount}
            tabIndex={current >= pageCount ? -1 : undefined}
            className={cn(base, current >= pageCount && disabled)}
            scroll={false}
          >
            Next <ChevronRight />
          </PendingLink>
        </div>
      ) : null}
    </nav>
  );
}

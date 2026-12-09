import { PendingLink } from "@/components/shared/pending/pending-link";
import type { Option } from "@/components/shared/option-select";
import { cn } from "@/lib/utils";
import { dealFilterParam, type DealFilter } from "../schemas";

/**
 * All · General · <each deal> chips above a contact's timeline (`?activityDeal=`).
 * Links keep the other sections' pages and start the timeline again at page 1.
 */
export function TimelineDealFilter({
  current,
  dealOptions,
  pathname,
  params,
}: {
  current: DealFilter;
  dealOptions: Option[];
  pathname: string;
  /** Other URL params to keep (e.g. `dealsPage`). */
  params: Record<string, string | undefined>;
}) {
  const chips: { key: string; label: string; filter: DealFilter }[] = [
    { key: "all", label: "All", filter: { kind: "all" } },
    { key: "general", label: "General", filter: { kind: "general" } },
    ...dealOptions.map((d) => ({ key: d.value, label: d.label, filter: { kind: "deal", dealId: d.value } as const })),
  ];
  const active = dealFilterParam(current) ?? "all";

  const href = (f: DealFilter) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
    const value = dealFilterParam(f);
    if (value) qs.set("activityDeal", value);
    const s = qs.toString();
    return s ? `${pathname}?${s}` : pathname;
  };

  return (
    <nav aria-label="Show entries about" className="flex flex-wrap gap-1.5">
      {chips.map((c) => {
        const selected = (dealFilterParam(c.filter) ?? "all") === active;
        return (
          <PendingLink
            key={c.key}
            href={href(c.filter)}
            scroll={false}
            aria-current={selected ? "page" : undefined}
            title={c.label}
            className={cn(
              "inline-flex max-w-64 items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              selected ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <span className="truncate">{c.label}</span>
          </PendingLink>
        );
      })}
    </nav>
  );
}

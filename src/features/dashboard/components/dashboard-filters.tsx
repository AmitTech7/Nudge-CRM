import { LinkTabs } from "@/components/shared/link-tabs";
import { PendingLink } from "@/components/shared/pending/pending-link";
import { cn } from "@/lib/utils";
import { dashboardHref, dashboardPeriods, type DashboardPeriod, type DashboardScope } from "../periods";

/** Period tabs + Team / Just mine. Both live in the URL; the summary refreshes with a skeleton. */
export function DashboardFilters({ period, scope }: { period: DashboardPeriod; scope: DashboardScope }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <LinkTabs label="Period" tabs={dashboardPeriods} current={period} href={(p) => dashboardHref({ period: p as DashboardPeriod, scope })} />
      <nav aria-label="Whose numbers" className="inline-flex w-fit rounded-lg border bg-muted/40 p-0.5">
        {(
          [
            { value: "team", label: "Team" },
            { value: "mine", label: "Just mine" },
          ] as const
        ).map((o) => (
          <PendingLink
            key={o.value}
            href={dashboardHref({ period, scope: o.value })}
            aria-current={scope === o.value ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              scope === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
          </PendingLink>
        ))}
      </nav>
    </div>
  );
}

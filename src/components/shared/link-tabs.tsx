import { PendingLink } from "@/components/shared/pending/pending-link";
import { cn } from "@/lib/utils";

/** Underlined tabs that are links (the URL holds the choice), refreshing their region while loading. */
export function LinkTabs({
  label,
  tabs,
  current,
  href,
}: {
  /** Accessible name of the tab row, e.g. "Quote status". */
  label: string;
  tabs: readonly { value: string; label: string }[];
  current: string;
  href: (value: string) => string;
}) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((t) => {
        const active = t.value === current;
        return (
          <PendingLink
            key={t.value}
            href={href(t.value)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </PendingLink>
        );
      })}
    </nav>
  );
}

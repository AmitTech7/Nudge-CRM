import { PendingLink } from "@/components/shared/pending/pending-link";
import { SearchInput } from "@/components/shared/search-input";
import { buttonVariants } from "@/components/ui/button";

/** Search box + extra filters + "Clear filters" link, used above every list and board. */
export function ListToolbar({
  searchPlaceholder,
  filters,
  clearHref,
}: {
  searchPlaceholder: string;
  /** Extra filter controls (tag chip, owner select …). */
  filters?: React.ReactNode;
  /** When set (i.e. filters are active), shows "Clear filters" linking here. */
  clearHref?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SearchInput placeholder={searchPlaceholder} />
      {filters}
      {clearHref ? (
        <PendingLink href={clearHref} className={buttonVariants({ variant: "ghost", size: "lg" })}>
          Clear filters
        </PendingLink>
      ) : null}
    </div>
  );
}

import { PendingLink } from "@/components/shared/pending/pending-link";
import { Badge } from "@/components/ui/badge";

/** Read-only tags. With `filterHref`, each tag links to a filtered list (e.g. /contacts?tag=vip). */
export function TagBadges({ tags, filterHref }: { tags: string[]; filterHref?: string }) {
  if (!tags.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) =>
        filterHref ? (
          <PendingLink key={tag} href={`${filterHref}?tag=${encodeURIComponent(tag)}`}>
            <Badge variant="secondary" className="hover:bg-secondary/70">{tag}</Badge>
          </PendingLink>
        ) : (
          <Badge key={tag} variant="secondary">{tag}</Badge>
        )
      )}
    </div>
  );
}

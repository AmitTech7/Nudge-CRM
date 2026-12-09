import { PendingLink } from "@/components/shared/pending/pending-link";
import { X } from "lucide-react";

/** Shows the active ?tag= filter with a link that clears it (keeps the search query). */
export function ActiveTagFilter({ pathname, tag, q }: { pathname: string; tag: string; q: string }) {
  if (!tag) return null;
  const href = q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border bg-secondary px-3 py-1.5 text-sm">
      Tag: <strong className="font-medium">{tag}</strong>
      <PendingLink href={href} aria-label={`Clear tag filter ${tag}`} className="text-muted-foreground hover:text-foreground">
        <X className="size-4" />
      </PendingLink>
    </span>
  );
}

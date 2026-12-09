import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/**
 * "Export CSV": downloads what the list shows, with its current filters.
 * A plain link to a route handler (a file download, not a page change).
 */
export function ExportButton({ pathname, params }: { pathname: string; params: Record<string, string> }) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return (
    <a href={`${pathname}/export${query ? `?${query}` : ""}`} download className={buttonVariants({ variant: "outline", size: "lg" })}>
      <Download aria-hidden /> Export CSV
    </a>
  );
}

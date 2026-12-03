import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** "← All contacts" link at the top of detail pages. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> {label}
    </Link>
  );
}

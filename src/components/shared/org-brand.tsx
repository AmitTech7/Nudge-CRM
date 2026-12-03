import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

const initials = (name: string) =>
  name
    .split(/[\s\-_.]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

/** Hidden (but still read by screen readers) when the desktop sidebar is collapsed. */
const hideWhenCollapsed = "group-data-[collapsed=true]/sidebar:sr-only";

/**
 * Workspace brand for the app shell: the business logo (or a tile with its initials) and its name.
 * Long names wrap to two lines. `logoUrl` is a short-lived signed URL.
 */
export function OrgBrand({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  return (
    <Link
      href="/dashboard"
      title={name}
      className={cn("flex min-w-0 items-center gap-2.5 group-data-[collapsed=true]/sidebar:justify-center", className)}
    >
      {logoUrl ? (
        // unoptimized: the private, signed URL must not be cached by the image optimizer
        <Image
          src={logoUrl}
          alt={`${name} logo`}
          width={64}
          height={32}
          unoptimized
          className="h-8 w-auto max-w-16 shrink-0 object-contain group-data-[collapsed=true]/sidebar:max-w-8"
        />
      ) : (
        <span
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground"
          aria-hidden
        >
          {initials(name)}
        </span>
      )}
      <span className={cn("line-clamp-2 min-w-0 font-semibold leading-tight tracking-tight break-words", hideWhenCollapsed)}>
        {name}
      </span>
    </Link>
  );
}

/** Placeholder while the workspace loads (same size, so nothing jumps). */
export function OrgBrandSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5 group-data-[collapsed=true]/sidebar:justify-center", className)} aria-hidden>
      <span className="size-8 shrink-0 animate-pulse rounded-lg bg-muted" />
      <span className={cn("h-4 w-28 animate-pulse rounded bg-muted", "group-data-[collapsed=true]/sidebar:hidden")} />
    </div>
  );
}

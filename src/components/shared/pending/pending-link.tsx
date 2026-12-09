"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePendingRegion } from "./pending-region";

type PendingLinkProps = Omit<React.ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * <Link> for same-page navigation (pagination, tabs, filters, ‹ ›): navigates inside the nearest
 * <PendingRegion>'s transition so its section shows a skeleton until the new data arrives.
 * Keeps a real href — prefetching, Ctrl/⌘-click and "open in new tab" work as usual.
 */
export function PendingLink({ href, onClick, scroll = true, replace = false, ...props }: PendingLinkProps) {
  const router = useRouter();
  const { startTransition } = usePendingRegion();

  return (
    <Link
      href={href}
      scroll={scroll}
      replace={replace}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        startTransition(() => (replace ? router.replace(href, { scroll }) : router.push(href, { scroll })));
      }}
    />
  );
}

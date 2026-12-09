"use client";

import { createContext, useCallback, useContext, useTransition, type TransitionStartFunction } from "react";
import { cn } from "@/lib/utils";

type PendingRegionValue = { isPending: boolean; startTransition: TransitionStartFunction };

const PendingRegionContext = createContext<PendingRegionValue | null>(null);

/**
 * A section that refreshes as a unit (a table, the calendar grid, a timeline…).
 * Wrap the section *and* the controls that refresh it (filters, pagination, add / edit / delete):
 * anything inside that navigates with <PendingLink> or saves with useRegionAction() runs in this
 * region's transition, and <PendingContent> shows its skeleton until the fresh data is on screen.
 */
export function PendingRegion({ children }: { children: React.ReactNode }) {
  const [isPending, startTransition] = useTransition();
  return <PendingRegionContext.Provider value={{ isPending, startTransition }}>{children}</PendingRegionContext.Provider>;
}

/**
 * The data part of a region: swapped for `fallback` (a skeleton of the same shape) while the region
 * refreshes. The real content stays mounted but hidden, so open edit panels keep what was typed.
 */
export function PendingContent({
  fallback,
  children,
  className,
}: {
  fallback: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const region = useContext(PendingRegionContext);
  const pending = region?.isPending ?? false;
  return (
    <div className={className} aria-busy={pending || undefined}>
      {pending ? (
        <>
          <span className="sr-only" role="status">Refreshing…</span>
          {fallback}
        </>
      ) : null}
      <div hidden={pending} className={cn(pending && "hidden")}>
        {children}
      </div>
    </div>
  );
}

/** The nearest region's transition (or a local one outside any region). */
export function usePendingRegion(): PendingRegionValue {
  const region = useContext(PendingRegionContext);
  const [isPending, startTransition] = useTransition();
  return region ?? { isPending, startTransition };
}

/**
 * Run a Server Action inside the region's transition: the region shows its skeleton until the action
 * *and* the refreshed data have rendered. Resolves with the action's result (for toasts / field errors).
 */
export function useRegionAction() {
  const { startTransition } = usePendingRegion();
  return useCallback(
    <T,>(fn: () => Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        startTransition(async () => {
          try {
            resolve(await fn());
          } catch (error) {
            reject(error);
          }
        });
      }),
    [startTransition]
  );
}

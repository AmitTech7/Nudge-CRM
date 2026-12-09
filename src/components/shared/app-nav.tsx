"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, CalendarDays, FileText, Handshake, LayoutDashboard, ListChecks, Settings, Users, type LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { LabelEntity } from "@/lib/labels";
import { useWords } from "./words-provider";
import { useSidebar } from "./sidebar/sidebar-context";

/** `entity` items show the workspace's own word ("Clients" instead of "Contacts"). */
type NavItem = { href: string; label: string; icon: LucideIcon; entity?: LabelEntity };

export const appNavItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/contacts", label: "Contacts", icon: Users, entity: "contact" },
  { href: "/companies", label: "Companies", icon: Building2, entity: "company" },
  { href: "/deals", label: "Deals", icon: Handshake, entity: "deal" },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** A count next to a nav item (e.g. tasks due). `urgent` turns it red; `label` is read by screen readers. */
export type NavBadge = { count: number; urgent?: boolean; label: string };

type AppNavProps = { onNavigate?: () => void; badges?: Record<string, NavBadge> };

/**
 * Vertical app navigation; highlights the current section.
 * In a collapsed sidebar it shows icons only, with the name in a tooltip.
 * The pathname is request data, so the highlighted version streams in behind
 * <Suspense>; the fallback renders the same links without a highlight.
 */
export function AppNav(props: AppNavProps) {
  return (
    <Suspense fallback={<NavLinks {...props} pathname={null} />}>
      <ActiveNav {...props} />
    </Suspense>
  );
}

function ActiveNav(props: AppNavProps) {
  return <NavLinks {...props} pathname={usePathname()} />;
}

function NavLinks({ onNavigate, pathname, badges }: AppNavProps & { pathname: string | null }) {
  const { collapsed } = useSidebar();

  return (
    <nav aria-label="Main" className="grid gap-1">
      {appNavItems.map(({ href, label: defaultLabel, icon: Icon, entity }) => {
        const label = <NavLabel label={defaultLabel} entity={entity} />;
        const active = pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
        const badge = badges?.[href];
        const showBadge = Boolean(badge && badge.count > 0);
        const count = badge && badge.count > 99 ? "99+" : badge?.count;
        const badgeColor = badge?.urgent ? "bg-destructive text-white" : "bg-primary text-primary-foreground";

        const linkProps = {
          href,
          onClick: onNavigate,
          "aria-current": active ? ("page" as const) : undefined,
          className: cn(
            "flex items-center gap-2.5 rounded-lg py-2 text-sm font-medium transition-colors",
            collapsed ? "relative justify-center px-0" : "px-3",
            active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
          ),
        };
        const content = (
          <>
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className={cn(collapsed && "sr-only")}>{label}</span>
            {showBadge && badge ? (
              <span
                className={cn(
                  "rounded-full text-center font-semibold tabular-nums",
                  badgeColor,
                  collapsed ? "absolute top-0.5 right-1 min-w-4 px-1 text-[0.6rem] leading-4" : "ml-auto min-w-5 px-1.5 text-xs"
                )}
              >
                <span aria-hidden>{count}</span>
                <span className="sr-only">({badge.label})</span>
              </span>
            ) : null}
          </>
        );

        if (!collapsed) {
          return (
            <Link key={href} {...linkProps}>
              {content}
            </Link>
          );
        }
        return (
          <Tooltip key={href}>
            <TooltipTrigger render={<Link {...linkProps} />}>{content}</TooltipTrigger>
            <TooltipContent side="right">
              {label}
              {showBadge && badge ? <span className="opacity-70"> · {badge.label}</span> : null}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

/** A renamable nav label streams in once the workspace's words load; a short placeholder until then. */
function NavLabel({ label, entity }: { label: string; entity?: LabelEntity }) {
  if (!entity) return label;
  return (
    <Suspense fallback={<span className="inline-block h-3 w-16 animate-pulse rounded bg-muted align-middle" aria-hidden />}>
      <EntityLabel entity={entity} />
    </Suspense>
  );
}

function EntityLabel({ entity }: { entity: LabelEntity }) {
  return useWords()[entity].many;
}

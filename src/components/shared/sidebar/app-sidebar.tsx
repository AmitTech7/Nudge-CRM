"use client";

import { useEffect } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SidebarProvider, useSidebar } from "./sidebar-context";

type Slots = { brand: React.ReactNode; nav: React.ReactNode; footer: React.ReactNode };

/**
 * Desktop sidebar (md+). Collapses to icons only; the choice is kept in a cookie.
 * Children style themselves with `group-data-[collapsed=true]/sidebar:*`.
 */
export function AppSidebar({ defaultCollapsed, ...slots }: Slots & { defaultCollapsed: boolean }) {
  return (
    <SidebarProvider defaultCollapsed={defaultCollapsed}>
      <SidebarFrame {...slots} />
    </SidebarProvider>
  );
}

function SidebarFrame({ brand, nav, footer }: Slots) {
  const { collapsed, toggle } = useSidebar();

  // Ctrl/⌘ + B toggles the sidebar (like VS Code).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        "group/sidebar sticky top-0 hidden h-svh shrink-0 flex-col gap-6 overflow-x-hidden border-r bg-muted/30 py-4 transition-[width] duration-200 md:flex",
        collapsed ? "w-16 px-2" : "w-60 px-4"
      )}
    >
      {brand}
      {nav}
      <div className="mt-auto grid gap-3">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size={collapsed ? "icon" : "sm"}
                onClick={toggle}
                aria-label={label}
                aria-expanded={!collapsed}
                className={cn("text-muted-foreground hover:text-foreground", collapsed ? "mx-auto" : "justify-start gap-2.5 px-3")}
              />
            }
          >
            {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
            {collapsed ? null : <span>Collapse</span>}
          </TooltipTrigger>
          <TooltipContent side="right">
            {label} <span className="opacity-70">(Ctrl+B)</span>
          </TooltipContent>
        </Tooltip>
        {footer}
      </div>
    </aside>
  );
}

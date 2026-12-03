"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AppNav, type NavBadge } from "./app-nav";

/** Sidebar navigation as a slide-in sheet below the md breakpoint. `brand` is the workspace logo/name. */
export function MobileNav({ brand, badges }: { brand: React.ReactNode; badges?: Record<string, NavBadge> }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" />}
      >
        <Menu />
      </SheetTrigger>
      <SheetContent side="left" className="w-64">
        <SheetHeader>
          <SheetTitle>{brand}</SheetTitle>
        </SheetHeader>
        <div className="px-3">
          <AppNav onNavigate={() => setOpen(false)} badges={badges} />
        </div>
        <p className="mt-auto px-5 pb-5 text-xs text-muted-foreground">
          Powered by <span className="font-semibold text-foreground/80">Nudge</span>
        </p>
      </SheetContent>
    </Sheet>
  );
}

"use client";

import { AlarmClock } from "lucide-react";
import { toast } from "sonner";
import { usePendingRegion } from "@/components/shared/pending/pending-region";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { snoozeTask } from "../actions";
import { snoozeOptions } from "../schemas";

/** "Snooze" menu: push a task to tomorrow, 3 days or next week. */
export function SnoozeMenu({ taskId, title, variant = "icon" }: { taskId: string; title: string; variant?: "icon" | "button" }) {
  const { isPending: pending, startTransition } = usePendingRegion();
  const snooze = (days: number) =>
    startTransition(async () => {
      const result = await snoozeTask(taskId, days);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        render={
          variant === "icon" ? (
            <Button variant="ghost" size="icon-sm" aria-label={`Snooze ${title}`} className="text-muted-foreground hover:text-foreground" />
          ) : (
            <Button variant="outline" size="lg" />
          )
        }
      >
        <AlarmClock aria-hidden />
        {variant === "button" ? "Snooze" : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Snooze until</DropdownMenuLabel>
          {snoozeOptions.map((o) => (
            <DropdownMenuItem key={o.days} onClick={() => snooze(o.days)}>
              {o.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

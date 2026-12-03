"use client";

import { ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Stage } from "@/features/pipelines/schemas";
import { stageDotClass } from "@/features/pipelines/stage-colors";

/**
 * "Move to…" menu: changes a deal's stage without dragging (keyboard / screen reader friendly).
 * `compact` renders an icon button for kanban cards.
 */
export function MoveToMenu({
  dealTitle,
  currentStageId,
  stages,
  onMove,
  compact = false,
}: {
  dealTitle: string;
  currentStageId: string;
  stages: Stage[];
  onMove: (stageId: string) => void;
  compact?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          compact ? (
            <Button variant="ghost" size="icon-sm" aria-label={`Move ${dealTitle} to another stage`} />
          ) : (
            <Button variant="outline" size="lg" />
          )
        }
      >
        <ArrowRightLeft />
        {compact ? null : "Move to…"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Move to stage</DropdownMenuLabel>
          {stages.map((s) => (
            <DropdownMenuItem key={s.id} disabled={s.id === currentStageId} onClick={() => onMove(s.id)}>
              <span className={cn("size-2 shrink-0 rounded-full", stageDotClass[s.color])} aria-hidden />
              <span className="truncate">{s.name}</span>
              {s.id === currentStageId ? <span className="ml-auto text-xs text-muted-foreground">Current</span> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

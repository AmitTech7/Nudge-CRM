"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";

import { formatMoney } from "@/lib/currencies";
import { cn } from "@/lib/utils";
import type { Stage } from "@/features/pipelines/schemas";
import { stageBorderClass, stageDotClass } from "@/features/pipelines/stage-colors";
import { moveDeal } from "../actions";
import type { Deal } from "../queries";
import type { CustomField } from "@/features/custom-fields/schemas";
import { DealCard } from "./deal-card";
import { useWords } from "@/components/shared/words-provider";

type Move = { id: string; stageId: string };

/**
 * Kanban board: one column per stage. Drag a card (mouse, or long-press on touch) or use its
 * "Move to…" menu. The card moves immediately; if saving fails it snaps back with a toast.
 */
export function DealsBoard({
  stages,
  deals,
  currency,
  owners,
  today,
  followUps,
  canMove,
  cardField,
}: {
  stages: Stage[];
  deals: Deal[];
  currency: string;
  owners: Record<string, string>;
  today: string;
  /** deal id → next open task due date (YYYY-MM-DD). */
  followUps: Record<string, string>;
  /** Permission to change a deal's stage; without it the board is read-only. */
  canMove: boolean;
  /** First custom field marked "Show in list": shown on each card. */
  cardField?: CustomField;
}) {
  const [optimisticDeals, applyMove] = useOptimistic(deals, (state: Deal[], move: Move) =>
    state.map((d) => (d.id === move.id ? { ...d, stage_id: move.stageId } : d))
  );
  const [, startTransition] = useTransition();
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Long-press to drag on touch screens, so swiping still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } })
  );

  const move = (id: string, stageId: string) => {
    const deal = optimisticDeals.find((d) => d.id === id);
    if (!deal || deal.stage_id === stageId) return;
    startTransition(async () => {
      applyMove({ id, stageId });
      const result = await moveDeal(id, stageId);
      if (!result.ok) toast.error(result.message);
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (over) move(String(active.id), String(over.id));
  };

  const ownerName = (id: string | null) => (id ? owners[id] ?? null : null);
  const activeDeal = activeId ? optimisticDeals.find((d) => d.id === activeId) : undefined;

  return (
    <DndContext
      id="deals-board"
      sensors={sensors}
      onDragStart={({ active }) => setActiveId(String(active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 md:snap-none lg:-mx-8 lg:px-8">
        {stages.map((stage) => {
          const columnDeals = optimisticDeals.filter((d) => d.stage_id === stage.id);
          return (
            <BoardColumn
              key={stage.id}
              stage={stage}
              count={columnDeals.length}
              total={formatMoney(columnDeals.reduce((sum, d) => sum + (d.value ?? 0), 0), currency)}
            >
              {columnDeals.map((deal) => (
                <DraggableCard key={deal.id} id={deal.id} disabled={!canMove}>
                  <DealCard
                    deal={deal}
                    stages={stages}
                    ownerName={ownerName(deal.owner_id)}
                    currency={currency}
                    today={today}
                    followUp={followUps[deal.id]}
                    cardField={cardField}
                    onMove={canMove ? (stageId) => move(deal.id, stageId) : undefined}
                  />
                </DraggableCard>
              ))}
            </BoardColumn>
          );
        })}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeDeal ? (
          <DealCard
            overlay
            deal={activeDeal}
            stages={stages}
            ownerName={ownerName(activeDeal.owner_id)}
            currency={currency}
            today={today}
            followUp={followUps[activeDeal.id]}
            cardField={cardField}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function BoardColumn({
  stage,
  count,
  total,
  children,
}: {
  stage: Stage;
  count: number;
  total: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const w = useWords();
  return (
    <section
      ref={setNodeRef}
      aria-label={`${stage.name}: ${count} ${count === 1 ? w.deal.oneLower : w.deal.manyLower}, ${total}`}
      className={cn(
        "flex max-h-[calc(100svh-15rem)] min-h-64 w-72 shrink-0 snap-start flex-col rounded-xl border border-t-4 bg-muted/40 transition-colors",
        stageBorderClass[stage.color],
        isOver && "bg-primary/5 ring-2 ring-primary/30"
      )}
    >
      <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span className={cn("size-2 shrink-0 rounded-full", stageDotClass[stage.color])} aria-hidden />
          <span className="truncate">{stage.name}</span>
          <span className="rounded-full bg-background px-1.5 text-xs font-medium text-muted-foreground tabular-nums">{count}</span>
        </h2>
        <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{total}</span>
      </header>
      <div className="grid flex-1 content-start gap-2 overflow-y-auto px-2 pb-2">
        {children}
        {count === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
            Drop {w.deal.manyLower} here
          </p>
        ) : null}
      </div>
    </section>
  );
}

function DraggableCard({ id, disabled, children }: { id: string; disabled: boolean; children: React.ReactNode }) {
  // Pointer/touch only: keyboard users move cards with the "Move to…" menu.
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, disabled });
  return (
    <div ref={setNodeRef} {...listeners} className={cn("touch-manipulation", isDragging && "opacity-40", disabled && "[&>*]:cursor-default")}>
      {children}
    </div>
  );
}

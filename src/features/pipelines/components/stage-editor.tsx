"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { CreateButton } from "@/components/shared/actions/create-button";
import { IconAction } from "@/components/shared/actions/icon-action";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormSheet } from "@/components/shared/form-sheet";
import { PendingContent, PendingRegion, useRegionAction } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";
import { deleteStage, reorderStages } from "../actions";
import { followUpLabel, stageKindLabel, type Stage } from "../schemas";
import { useWords } from "@/components/shared/words-provider";
import { StageBadge } from "./stage-badge";
import { StageForm } from "./stage-form";

/**
 * Admin editor for the pipeline's stages: add, rename/recolour, reorder, delete.
 * Adding, editing and deleting show the list's skeleton while it refreshes; reordering is instant.
 */
export function StageEditor({ stages }: { stages: Stage[] }) {
  return (
    <PendingRegion>
      <StageList stages={stages} />
    </PendingRegion>
  );
}

function StageList({ stages }: { stages: Stage[] }) {
  const w = useWords();
  const run = useRegionAction();
  // Optimistic order while a reorder is saving; null = follow the server's order.
  const [pendingOrder, setPendingOrder] = useState<Stage[] | null>(null);
  const [saving, startSaving] = useTransition();
  const [editing, setEditing] = useState<Stage | null>(null);
  const [deleting, setDeleting] = useState<Stage | null>(null);
  const list = pendingOrder ?? stages;

  const move = (index: number, delta: number) => {
    const next = [...list];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setPendingOrder(next);
    startSaving(async () => {
      const result = await reorderStages(next.map((s) => s.id));
      if (!result.ok) toast.error(result.message);
      setPendingOrder(null);
    });
  };

  const onDelete = async () => {
    if (!deleting) return;
    const result = await run(() => deleteStage(deleting.id));
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    setDeleting(null);
  };

  return (
    <div className="space-y-4">
      <PendingContent fallback={<CardListSkeleton rows={list.length} />}>
        <ol className="divide-y rounded-lg border" aria-busy={saving}>
          {list.map((stage, i) => (
            <li key={stage.id} className="flex items-center gap-3 px-3 py-2">
              <span className="w-5 text-right text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <StageBadge name={stage.name} color={stage.color} className="min-w-0" />
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {stageKindLabel(stage.kind)}
                {followUpLabel(stage.followUpDays) ? ` · ${followUpLabel(stage.followUpDays)}` : ""}
              </span>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <IconAction icon={ArrowUp} label={`Move ${stage.name} up`} tooltip="Move up" disabled={i === 0 || saving} onClick={() => move(i, -1)} />
                <IconAction icon={ArrowDown} label={`Move ${stage.name} down`} tooltip="Move down" disabled={i === list.length - 1 || saving} onClick={() => move(i, 1)} />
                <IconAction icon={Pencil} label={`Edit ${stage.name}`} tooltip="Edit" onClick={() => setEditing(stage)} />
                <IconAction icon={Trash2} label={`Delete ${stage.name}`} tooltip="Delete" destructive onClick={() => setDeleting(stage)} />
              </div>
            </li>
          ))}
        </ol>
      </PendingContent>

      <CreateButton
        label="Add stage"
        variant="outline"
        title="Add stage"
        description={`A new column on your ${w.deal.manyLower} board.`}
        renderForm={(close) => <StageForm onDone={close} />}
      />
      <FormSheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} title="Edit stage">
        {editing ? (
          <StageForm
            key={editing.id}
            stageId={editing.id}
            defaultValues={{ name: editing.name, color: editing.color, kind: editing.kind, followUpDays: editing.followUpDays === null ? "" : String(editing.followUpDays) }}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </FormSheet>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete the "${deleting?.name ?? ""}" stage?`}
        description={`The column is removed from your ${w.deal.manyLower} board. Stages that still have ${w.deal.manyLower} can't be deleted.`}
        onConfirm={onDelete}
      />
    </div>
  );
}

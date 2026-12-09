"use client";

import { toast } from "sonner";
import { usePendingRegion } from "@/components/shared/pending/pending-region";
import type { Stage } from "@/features/pipelines/schemas";
import { moveDeal } from "../actions";
import { MoveToMenu } from "./move-to-menu";

/** "Move to…" button for the deal page; the page refreshes with the new stage after saving. */
export function DealStageMenu({ dealId, dealTitle, currentStageId, stages }: {
  dealId: string;
  dealTitle: string;
  currentStageId: string;
  stages: Stage[];
}) {
  const { isPending: pending, startTransition } = usePendingRegion();
  const onMove = (stageId: string) =>
    startTransition(async () => {
      const result = await moveDeal(dealId, stageId);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });

  return (
    <div aria-busy={pending} className={pending ? "pointer-events-none opacity-70" : undefined}>
      <MoveToMenu dealTitle={dealTitle} currentStageId={currentStageId} stages={stages} onMove={onMove} />
    </div>
  );
}

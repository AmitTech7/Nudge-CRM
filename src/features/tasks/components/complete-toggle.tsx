"use client";

import { useOptimistic } from "react";
import { toast } from "sonner";
import { usePendingRegion } from "@/components/shared/pending/pending-region";
import { Checkbox } from "@/components/ui/checkbox";
import { completeTask } from "../actions";

/** Tick a task done (or undone). Updates instantly; a toast offers "Undo". */
export function CompleteToggle({ taskId, title, done, disabled = false }: {
  taskId: string;
  title: string;
  done: boolean;
  disabled?: boolean;
}) {
  const [checked, setChecked] = useOptimistic(done);
  // The surrounding section shows its skeleton until the list has refreshed.
  const { startTransition } = usePendingRegion();

  const set = (next: boolean) =>
    startTransition(async () => {
      setChecked(next);
      const result = await completeTask(taskId, next);
      if (!result.ok) return void toast.error(result.message);
      if (next) {
        toast.success(result.message, {
          // The row may have left the list by now, so undo talks to the server directly.
          action: {
            label: "Undo",
            onClick: () =>
              void completeTask(taskId, false).then((r) => (r.ok ? toast.success(r.message) : toast.error(r.message))),
          },
        });
      } else {
        toast.success(result.message);
      }
    });

  return (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onCheckedChange={(v) => set(v === true)}
      aria-label={checked ? `Mark "${title}" as not done` : `Mark "${title}" as done`}
      className="size-5"
    />
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { FormSheet } from "@/components/shared/form-sheet";
import { Button } from "@/components/ui/button";
import type { Permissions } from "@/lib/permissions";
import type { ActionResult } from "@/types";
import { IconAction } from "./icon-action";

export type EntityActionsProps = {
  /** Shown in labels and the delete confirmation, e.g. "Siya Gupta". */
  name: string;
  /** Edit panel title, e.g. "Edit contact". */
  editTitle: string;
  /** The edit form; call `close` after a successful save. */
  renderEditForm: (close: () => void) => React.ReactNode;
  onDelete: () => Promise<ActionResult>;
  deleteDescription: string;
  permissions: Pick<Permissions, "canEdit" | "canDelete">;
  /** `icons` → table row icon buttons; `buttons` → detail page header buttons. */
  variant?: "icons" | "buttons";
  /** Extra record-specific controls shown before Edit (e.g. a task's Snooze). */
  extra?: React.ReactNode;
};

/**
 * Edit + delete for any record: opens the edit panel, confirms deletes, shows toasts and
 * follows the action's redirect on detail pages. Controls the user isn't allowed to use are hidden.
 */
export function EntityActions({
  name,
  editTitle,
  renderEditForm,
  onDelete,
  deleteDescription,
  permissions,
  variant = "icons",
  extra,
}: EntityActionsProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { canEdit, canDelete } = permissions;
  const run = useRegionAction();

  if (!canEdit && !canDelete && !extra) {
    return variant === "icons" ? <span className="text-muted-foreground" aria-label="No actions available">—</span> : null;
  }

  const confirmDelete = async () => {
    const result = await run(onDelete);
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    setDeleteOpen(false);
    if (variant === "buttons" && result.redirectTo) router.push(result.redirectTo);
  };

  return (
    <>
      {variant === "icons" ? (
        <div className="flex items-center justify-end gap-0.5">
          {extra}
          {canEdit ? <IconAction icon={Pencil} label={`Edit ${name}`} tooltip="Edit" onClick={() => setEditOpen(true)} /> : null}
          {canDelete ? (
            <IconAction icon={Trash2} label={`Delete ${name}`} tooltip="Delete" destructive onClick={() => setDeleteOpen(true)} />
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {extra}
          {canEdit ? (
            <Button variant="outline" size="lg" onClick={() => setEditOpen(true)}>
              <Pencil /> Edit
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="destructive" size="lg" onClick={() => setDeleteOpen(true)}>
              <Trash2 /> Delete
            </Button>
          ) : null}
        </div>
      )}

      {canEdit ? (
        <FormSheet open={editOpen} onOpenChange={setEditOpen} title={editTitle}>
          {editOpen ? renderEditForm(() => setEditOpen(false)) : null}
        </FormSheet>
      ) : null}
      {canDelete ? (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={`Delete ${name}?`}
          description={deleteDescription}
          onConfirm={confirmDelete}
        />
      ) : null}
    </>
  );
}

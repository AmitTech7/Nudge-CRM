"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Asterisk, Columns3, Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { CreateButton } from "@/components/shared/actions/create-button";
import { IconAction } from "@/components/shared/actions/icon-action";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormSheet } from "@/components/shared/form-sheet";
import { PendingContent, useRegionAction } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";
import { Badge } from "@/components/ui/badge";
import { customFieldUsage, deleteCustomField, reorderCustomFields } from "../actions";
import { customFieldToInput, fieldTypeLabel, MAX_FIELDS, type CustomField, type CustomFieldEntity } from "../schemas";
import { CustomFieldForm } from "./custom-field-form";
import { useWords } from "@/components/shared/words-provider";

/**
 * Admin editor for one record type's custom fields: add, edit, reorder, delete.
 * Adding, editing and deleting show the list's skeleton while it refreshes; reordering is instant.
 * Render inside a PendingRegion (the tabs above it refresh the same region).
 */
export function CustomFieldEditor({ entity, fields }: { entity: CustomFieldEntity; fields: CustomField[] }) {
  const run = useRegionAction();
  const [pendingOrder, setPendingOrder] = useState<CustomField[] | null>(null);
  const [saving, startSaving] = useTransition();
  const [editing, setEditing] = useState<CustomField | null>(null);
  const [deleting, setDeleting] = useState<{ field: CustomField; count: number } | null>(null);
  const [checking, startChecking] = useTransition();
  const list = pendingOrder ?? fields;
  const term = useWords()[entity];
  const noun = { one: term.oneLower, many: term.manyLower };

  const move = (index: number, delta: number) => {
    const next = [...list];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setPendingOrder(next);
    startSaving(async () => {
      const result = await reorderCustomFields(entity, next.map((f) => f.id));
      if (!result.ok) toast.error(result.message);
      setPendingOrder(null);
    });
  };

  const askDelete = (field: CustomField) =>
    startChecking(async () => {
      const result = await customFieldUsage(field.id);
      if (!result.ok) return void toast.error(result.message);
      setDeleting({ field, count: result.data?.count ?? 0 });
    });

  const onDelete = async () => {
    if (!deleting) return;
    const result = await run(() => deleteCustomField(deleting.field.id));
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    setDeleting(null);
  };

  const deleteDescription = (count: number) =>
    count === 0
      ? `No ${noun.many} have a value for it yet. The field is removed from every form.`
      : `${count} ${count === 1 ? noun.one + " has" : noun.many + " have"} a value for it. The values are deleted too. This can't be undone.`;

  return (
    <div className="space-y-4">
      <PendingContent fallback={<CardListSkeleton rows={Math.max(list.length, 2)} />}>
        {list.length === 0 ? (
          <div className="flex items-start gap-3 rounded-lg border border-dashed p-4 text-sm">
            <SlidersHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-muted-foreground">
              No custom fields for {noun.many} yet. Add the details your team needs, like a budget, a preferred area or a travel date.
            </p>
          </div>
        ) : (
          <ol className="divide-y rounded-lg border" aria-busy={saving}>
            {list.map((field, i) => (
              <li key={field.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="w-5 text-right text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="min-w-0 truncate text-sm font-medium">{field.label}</span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{fieldTypeLabel(field.type)}</Badge>
                  {field.required ? (
                    <Badge variant="outline" className="gap-0.5">
                      <Asterisk className="size-3 text-destructive" aria-hidden strokeWidth={3} /> Required
                    </Badge>
                  ) : null}
                  {field.showInList ? (
                    <Badge variant="outline" className="gap-1">
                      <Columns3 className="size-3" aria-hidden /> In list
                    </Badge>
                  ) : null}
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <IconAction icon={ArrowUp} label={`Move ${field.label} up`} tooltip="Move up" disabled={i === 0 || saving} onClick={() => move(i, -1)} />
                  <IconAction
                    icon={ArrowDown}
                    label={`Move ${field.label} down`}
                    tooltip="Move down"
                    disabled={i === list.length - 1 || saving}
                    onClick={() => move(i, 1)}
                  />
                  <IconAction icon={Pencil} label={`Edit ${field.label}`} tooltip="Edit" onClick={() => setEditing(field)} />
                  <IconAction
                    icon={Trash2}
                    label={`Delete ${field.label}`}
                    tooltip="Delete"
                    destructive
                    disabled={checking}
                    onClick={() => askDelete(field)}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </PendingContent>

      {list.length < MAX_FIELDS ? (
        <CreateButton
          label="Add field"
          variant="outline"
          title={`Add ${term.aOne} field`}
          description={`Shows in every ${noun.one}'s form and details.`}
          renderForm={(close) => <CustomFieldForm entity={entity} onDone={close} />}
        />
      ) : (
        <p className="text-sm text-muted-foreground">You&apos;ve reached {MAX_FIELDS} fields. Delete one to add another.</p>
      )}

      <FormSheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} title="Edit field">
        {editing ? (
          <CustomFieldForm key={editing.id} entity={entity} fieldId={editing.id} defaultValues={customFieldToInput(editing)} onDone={() => setEditing(null)} />
        ) : null}
      </FormSheet>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete the "${deleting?.field.label ?? ""}" field?`}
        description={deleting ? deleteDescription(deleting.count) : ""}
        onConfirm={onDelete}
      />
    </div>
  );
}

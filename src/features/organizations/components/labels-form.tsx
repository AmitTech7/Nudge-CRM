"use client";

import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formBehavior } from "@/lib/forms";
import {
  DEFAULT_LABELS,
  isDefaultLabels,
  labelEntities,
  labelsSchema,
  MAX_LABEL_LENGTH,
  termFrom,
  type LabelEntity,
  type Labels,
  type LabelsInput,
} from "@/lib/labels";
import { updateLabelsAction } from "../actions";

const ROWS: Record<LabelEntity, { hint: string; example: string }> = {
  contact: { hint: "The people you sell to or serve.", example: "Client / Clients, Guest / Guests" },
  company: { hint: "The businesses those people work for.", example: "Account / Accounts, Agency / Agencies" },
  deal: { hint: "Each sale, booking or job you track on the board.", example: "Trip / Trips, Order / Orders" },
};

/** Settings → Words we use: rename Contact, Company and Deal for the whole workspace. */
export function LabelsForm({ defaultValue }: { defaultValue: Labels }) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LabelsInput>({
    resolver: zodResolver(labelsSchema),
    ...formBehavior,
    defaultValues: defaultValue,
  });
  const typed = useWatch({ control });

  const onSubmit = async (values: LabelsInput) => {
    const result = await updateLabelsAction(values);
    for (const [path, messages] of Object.entries(result.fieldErrors ?? {})) {
      if (messages?.[0]) setError(path as FieldPath<LabelsInput>, { message: messages[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    reset(values);
    toast.success(result.message);
  };

  // Live preview with whatever is typed so far (empty boxes fall back to the default word).
  const preview = (entity: LabelEntity) =>
    termFrom({
      one: typed[entity]?.one?.trim() || DEFAULT_LABELS[entity].one,
      many: typed[entity]?.many?.trim() || DEFAULT_LABELS[entity].many,
    });
  const showReset = !isDefaultLabels({
    contact: { one: typed.contact?.one ?? "", many: typed.contact?.many ?? "" },
    company: { one: typed.company?.one ?? "", many: typed.company?.many ?? "" },
    deal: { one: typed.deal?.one ?? "", many: typed.deal?.many ?? "" },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6">
      <div className="grid gap-5">
        {labelEntities.map((entity) => {
          const w = preview(entity);
          const oneId = `labels-${entity}-one`;
          const manyId = `labels-${entity}-many`;
          const oneError = errors[entity]?.one?.message;
          const manyError = errors[entity]?.many?.message;
          return (
            <fieldset key={entity} className="grid gap-3 rounded-lg border p-4">
              <legend className="px-1 text-sm font-medium">
                {DEFAULT_LABELS[entity].many}
                <span className="font-normal text-muted-foreground"> · {ROWS[entity].hint}</span>
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={oneId} label="One" required error={oneError}>
                  <Input
                    id={oneId}
                    className="h-10"
                    maxLength={MAX_LABEL_LENGTH}
                    autoComplete="off"
                    aria-invalid={!!oneError}
                    aria-describedby={oneError ? `${oneId}-error` : undefined}
                    {...register(`${entity}.one`)}
                  />
                </Field>
                <Field id={manyId} label="More than one" required error={manyError}>
                  <Input
                    id={manyId}
                    className="h-10"
                    maxLength={MAX_LABEL_LENGTH}
                    autoComplete="off"
                    aria-invalid={!!manyError}
                    aria-describedby={manyError ? `${manyId}-error` : undefined}
                    {...register(`${entity}.many`)}
                  />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                For example: {ROWS[entity].example}. Preview:{" "}
                <span className="text-foreground">
                  “Add {w.oneLower}”, “No {w.manyLower} yet”, “Pick {w.aOne}”
                </span>
              </p>
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton pending={isSubmitting} className="w-fit px-6">Save words</SubmitButton>
        {showReset ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => reset(DEFAULT_LABELS, { keepDefaultValues: true })}>
            <RotateCcw className="size-4" aria-hidden /> Use the default words
          </Button>
        ) : null}
      </div>
    </form>
  );
}

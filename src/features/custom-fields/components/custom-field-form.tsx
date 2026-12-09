"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock } from "lucide-react";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { createCustomField, updateCustomField } from "../actions";
import {
  customFieldSchema,
  customFieldTypes,
  emptyCustomField,
  fieldTypeLabel,
  hasChoices,
  MAX_CHOICES,
  MAX_LIST_FIELDS,
  type CustomFieldEntity,
  type CustomFieldInput,
  type CustomFieldType,
} from "../schemas";

export function CustomFieldForm({
  entity,
  fieldId,
  defaultValues = emptyCustomField,
  onDone,
}: {
  entity: CustomFieldEntity;
  /** Set when editing: the type is then fixed. */
  fieldId?: string;
  defaultValues?: CustomFieldInput;
  onDone: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomFieldInput>({ resolver: zodResolver(customFieldSchema), ...formBehavior, defaultValues });

  const run = useRegionAction();
  const onSubmit = async (values: CustomFieldInput) => {
    const result = await run(async () => (fieldId ? await updateCustomField(fieldId, values) : await createCustomField(entity, values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof CustomFieldInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const type = useWatch({ control, name: "type" });
  const typeHint = customFieldTypes.find((t) => t.value === type)?.hint;
  const err = (name: keyof CustomFieldInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="label" label="Field name" required error={errors.label?.message}>
        <Input
          id="label"
          className="h-10"
          placeholder="Budget"
          autoComplete="off"
          aria-invalid={!!errors.label}
          aria-describedby={err("label")}
          {...register("label")}
        />
      </Field>

      <Field id="type" label="Type" required error={errors.type?.message}>
        {fieldId ? (
          <p id="type" className="flex items-center gap-1.5 text-sm">
            <strong className="font-medium">{fieldTypeLabel(type)}</strong>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" aria-hidden /> can&apos;t be changed
            </span>
          </p>
        ) : (
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <OptionSelect
                id="type"
                value={field.value}
                onChange={(v) => field.onChange((v ?? "text") as CustomFieldType)}
                onBlur={field.onBlur}
                options={customFieldTypes.map((t) => ({ value: t.value, label: t.label }))}
                placeholder="Choose a type"
                invalid={!!errors.type}
                describedBy={errors.type ? "type-error" : "type-hint"}
              />
            )}
          />
        )}
        {typeHint ? (
          <p id="type-hint" className="text-xs text-muted-foreground">
            {typeHint}
            {fieldId ? null : " The type can't be changed later."}
          </p>
        ) : null}
      </Field>

      {hasChoices(type) ? (
        <Field id="choices" label="Choices" required error={errors.choices?.message}>
          <Textarea
            id="choices"
            rows={5}
            placeholder={"1 BHK\n2 BHK\n3 BHK"}
            aria-invalid={!!errors.choices}
            aria-describedby={errors.choices ? "choices-error" : "choices-hint"}
            {...register("choices")}
          />
          <p id="choices-hint" className="text-xs text-muted-foreground">
            One per line, up to {MAX_CHOICES}. Renaming or removing a choice keeps it on the records that already have it.
          </p>
        </Field>
      ) : null}

      <div className="grid gap-3">
        {type === "checkbox" ? null : (
          <Controller
            control={control}
            name="required"
            render={({ field }) => (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                <span>
                  <span className="font-medium">Required</span>
                  <span className="block text-muted-foreground">Must be filled in when someone adds or edits a record.</span>
                </span>
              </label>
            )}
          />
        )}
        <Controller
          control={control}
          name="showInList"
          render={({ field }) => (
            <label className="flex items-start gap-2 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                aria-invalid={!!errors.showInList}
                aria-describedby={err("showInList")}
              />
              <span>
                <span className="font-medium">Show in list</span>
                <span className="block text-muted-foreground">
                  Adds a column to the list{entity === "deal" ? " and shows it on the board cards" : ""}. Up to {MAX_LIST_FIELDS} fields.
                </span>
              </span>
            </label>
          )}
        />
        {errors.showInList?.message ? (
          <p id="showInList-error" role="alert" className="text-xs text-destructive">
            {errors.showInList.message}
          </p>
        ) : null}
      </div>

      <SubmitButton pending={isSubmitting}>{fieldId ? "Save field" : "Add field"}</SubmitButton>
    </form>
  );
}

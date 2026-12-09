"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { formBehavior } from "@/lib/forms";
import { useWords } from "@/components/shared/words-provider";
import { createStage, updateStage } from "../actions";
import { emptyStage, stageKinds, stageSchema, type StageInput, type StageKind } from "../schemas";
import { StageColorPicker } from "./stage-color-picker";
import { useRegionAction } from "@/components/shared/pending/pending-region";

export function StageForm({
  stageId,
  defaultValues = emptyStage,
  onDone,
}: {
  stageId?: string;
  defaultValues?: StageInput;
  onDone: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<StageInput>({ resolver: zodResolver(stageSchema), ...formBehavior, defaultValues });

  const w = useWords();
  const run = useRegionAction();
  const onSubmit = async (values: StageInput) => {
    // Saving refreshes the section this form belongs to (it shows its skeleton meanwhile).
    const result = await run(async () => (stageId ? await updateStage(stageId, values) : await createStage(values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof StageInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const kind = useWatch({ control, name: "kind" });
  const kindHint = stageKinds.find((k) => k.value === kind)?.hint(w.deal);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="name" label="Stage name" required error={errors.name?.message}>
        <Input
          id="name"
          className="h-10"
          placeholder="Site visit"
          autoComplete="off"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "name-error" : undefined}
          {...register("name")}
        />
      </Field>
      <Field id="kind" label="What does this stage mean?" required error={errors.kind?.message}>
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <OptionSelect
              id="kind"
              value={field.value}
              onChange={(v) => field.onChange((v ?? "open") as StageKind)}
              onBlur={field.onBlur}
              options={stageKinds.map((k) => ({ value: k.value, label: k.label }))}
              placeholder="Choose one"
              invalid={!!errors.kind}
              describedBy={errors.kind ? "kind-error" : "kind-hint"}
            />
          )}
        />
        {kindHint ? <p id="kind-hint" className="text-xs text-muted-foreground">{kindHint}</p> : null}
      </Field>
      {kind === "open" ? (
        <Field id="followUpDays" label="Follow up after (days)" error={errors.followUpDays?.message}>
          <Input
            id="followUpDays"
            className="h-10 w-32"
            type="number"
            inputMode="numeric"
            min={0}
            max={90}
            placeholder="Off"
            aria-invalid={!!errors.followUpDays}
            aria-describedby={errors.followUpDays ? "followUpDays-error" : "followUpDays-hint"}
            {...register("followUpDays")}
          />
          <p id="followUpDays-hint" className="text-xs text-muted-foreground">
            When a deal enters this stage, Nudge adds a follow-up task due this many days later. Leave empty for none.
          </p>
        </Field>
      ) : null}
      <Field id="color" label="Colour" required error={errors.color?.message}>
        <Controller
          control={control}
          name="color"
          render={({ field }) => (
            <StageColorPicker id="color" value={field.value} onChange={field.onChange} describedBy={errors.color ? "color-error" : undefined} />
          )}
        />
      </Field>
      <SubmitButton pending={isSubmitting}>{stageId ? "Save stage" : "Add stage"}</SubmitButton>
    </form>
  );
}

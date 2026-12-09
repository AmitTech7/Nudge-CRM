"use client";

import { useMemo } from "react";
import { Controller, useForm, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { useWords } from "@/components/shared/words-provider";
import { createDeal, updateDeal } from "../actions";
import type { DealFormOptions } from "../options";
import { dealSchema, emptyDeal, type DealInput } from "../schemas";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { CustomFieldInputs } from "@/features/custom-fields/components/custom-field-inputs";
import { customDataToForm, withCustomFields } from "@/features/custom-fields/schemas";

export function DealForm({
  dealId,
  defaultValues = emptyDeal,
  options,
  onDone,
}: {
  dealId?: string;
  defaultValues?: DealInput;
  options: DealFormOptions;
  onDone: () => void;
}) {
  const initialCustom = useMemo(
    () => defaultValues.custom ?? customDataToForm(options.customFields, undefined),
    [defaultValues.custom, options.customFields]
  );
  const schema = useMemo(() => withCustomFields(dealSchema, options.customFields, initialCustom), [options.customFields, initialCustom]);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<DealInput>({ resolver: zodResolver(schema), ...formBehavior, defaultValues: { ...defaultValues, custom: initialCustom } });

  const w = useWords();
  const run = useRegionAction();
  const onSubmit = async (values: DealInput) => {
    // Saving refreshes the section this form belongs to (it shows its skeleton meanwhile).
    const result = await run(async () => (dealId ? await updateDeal(dealId, values) : await createDeal(values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as Path<DealInput>, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof DealInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="title" label={`${w.deal.one} name`} required error={errors.title?.message}>
        <Input
          id="title"
          className="h-10"
          placeholder="Rahul — 2BHK flat in Pune"
          autoComplete="off"
          aria-invalid={!!errors.title}
          aria-describedby={err("title")}
          {...register("title")}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="contactId" label={w.contact.one} required error={errors.contactId?.message}>
          <Controller
            control={control}
            name="contactId"
            render={({ field }) => (
              <OptionSelect
                id="contactId"
                value={field.value || null}
                onChange={(v) => {
                  field.onChange(v ?? "");
                  // Pre-fill the company from the contact, unless one is already chosen.
                  const company = v ? options.contactCompany[v] : null;
                  if (company && !getValues("companyId")) setValue("companyId", company);
                }}
                onBlur={field.onBlur}
                options={options.contacts}
                placeholder={`Who is this ${w.deal.oneLower} for?`}
                invalid={!!errors.contactId}
                describedBy={err("contactId")}
              />
            )}
          />
        </Field>
        <Field id="companyId" label={w.company.one} error={errors.companyId?.message}>
          <Controller
            control={control}
            name="companyId"
            render={({ field }) => (
              <OptionSelect
                id="companyId"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={options.companies}
                noneLabel={`No ${w.company.oneLower}`}
                placeholder={`Choose ${w.company.aOne}`}
                describedBy={err("companyId")}
              />
            )}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="stageId" label="Stage" required error={errors.stageId?.message}>
          <Controller
            control={control}
            name="stageId"
            render={({ field }) => (
              <OptionSelect
                id="stageId"
                value={field.value || null}
                onChange={(v) => field.onChange(v ?? "")}
                onBlur={field.onBlur}
                options={options.stages}
                placeholder="Choose a stage"
                invalid={!!errors.stageId}
                describedBy={err("stageId")}
              />
            )}
          />
        </Field>
        <Field id="value" label={`Value (${options.currency})`} error={errors.value?.message}>
          <Input
            id="value"
            inputMode="decimal"
            className="h-10"
            placeholder="12500"
            autoComplete="off"
            aria-invalid={!!errors.value}
            aria-describedby={err("value")}
            {...register("value")}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="expectedCloseDate" label="Expected close date" error={errors.expectedCloseDate?.message}>
          <Input
            id="expectedCloseDate"
            type="date"
            className="h-10"
            aria-invalid={!!errors.expectedCloseDate}
            aria-describedby={err("expectedCloseDate")}
            {...register("expectedCloseDate")}
          />
        </Field>
        <Field id="ownerId" label="Owner" error={errors.ownerId?.message}>
          <Controller
            control={control}
            name="ownerId"
            render={({ field }) => (
              <OptionSelect
                id="ownerId"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={options.owners}
                noneLabel="Unassigned"
                placeholder="Choose an owner"
                invalid={!!errors.ownerId}
                describedBy={err("ownerId")}
              />
            )}
          />
        </Field>
      </div>
      <Field id="notes" label={`About this ${w.deal.oneLower}`} error={errors.notes?.message}>
        <Textarea
          id="notes"
          rows={4}
          placeholder="What are they looking for? Budget, timing, must-haves…"
          aria-invalid={!!errors.notes}
          aria-describedby={err("notes")}
          {...register("notes")}
        />
      </Field>

      <CustomFieldInputs fields={options.customFields} control={control} errors={errors.custom} initial={initialCustom} currency={options.currency} />

      <SubmitButton pending={isSubmitting}>{dealId ? "Save changes" : `Add ${w.deal.oneLower}`}</SubmitButton>
    </form>
  );
}

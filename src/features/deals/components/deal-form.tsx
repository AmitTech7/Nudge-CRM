"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { createDeal, updateDeal } from "../actions";
import type { DealFormOptions } from "../options";
import { dealSchema, emptyDeal, type DealInput } from "../schemas";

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
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<DealInput>({ resolver: zodResolver(dealSchema), ...formBehavior, defaultValues });

  const onSubmit = async (values: DealInput) => {
    const result = dealId ? await updateDeal(dealId, values) : await createDeal(values);
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof DealInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof DealInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="title" label="Deal name" required error={errors.title?.message}>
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
        <Field id="contactId" label="Contact" required error={errors.contactId?.message}>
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
                placeholder="Who is this deal for?"
                invalid={!!errors.contactId}
                describedBy={err("contactId")}
              />
            )}
          />
        </Field>
        <Field id="companyId" label="Company" error={errors.companyId?.message}>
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
                noneLabel="No company"
                placeholder="Choose a company"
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
      <Field id="notes" label="About this deal" error={errors.notes?.message}>
        <Textarea
          id="notes"
          rows={4}
          placeholder="What are they looking for? Budget, timing, must-haves…"
          aria-invalid={!!errors.notes}
          aria-describedby={err("notes")}
          {...register("notes")}
        />
      </Field>

      <SubmitButton pending={isSubmitting}>{dealId ? "Save changes" : "Add deal"}</SubmitButton>
    </form>
  );
}

"use client";

import { useMemo } from "react";
import { Controller, useForm, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { formBehavior } from "@/lib/forms";
import { useWords } from "@/components/shared/words-provider";
import { OptionSelect } from "@/components/shared/option-select";
import { TagInput } from "@/components/shared/tag-input";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCompany, updateCompany } from "../actions";
import { companySchema, emptyCompany, type CompanyInput } from "../schemas";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { CustomFieldInputs } from "@/features/custom-fields/components/custom-field-inputs";
import { customDataToForm, withCustomFields } from "@/features/custom-fields/schemas";
import type { CompanyFormOptions } from "../options";

export function CompanyForm({
  companyId,
  defaultValues = emptyCompany,
  options,
  onDone,
}: {
  companyId?: string;
  defaultValues?: CompanyInput;
  options: CompanyFormOptions;
  onDone: () => void;
}) {
  const w = useWords();
  const initialCustom = useMemo(
    () => defaultValues.custom ?? customDataToForm(options.customFields, undefined),
    [defaultValues.custom, options.customFields]
  );
  const schema = useMemo(() => withCustomFields(companySchema, options.customFields, initialCustom), [options.customFields, initialCustom]);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CompanyInput>({
    resolver: zodResolver(schema),
    ...formBehavior,
    defaultValues: { ...defaultValues, custom: initialCustom },
  });

  const run = useRegionAction();
  const onSubmit = async (values: CompanyInput) => {
    // Saving refreshes the section this form belongs to (it shows its skeleton meanwhile).
    const result = await run(async () => (companyId ? await updateCompany(companyId, values) : await createCompany(values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as Path<CompanyInput>, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof CompanyInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="name" label={`${w.company.one} name`} required error={errors.name?.message}>
        <Input id="name" className="h-10" placeholder="Northwind Traders" aria-invalid={!!errors.name} aria-describedby={err("name")} {...register("name")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="email" label="Email" required error={errors.email?.message}>
          <Input id="email" type="email" className="h-10" placeholder="hello@northwind.com" aria-invalid={!!errors.email} aria-describedby={err("email")} {...register("email")} />
        </Field>
        <Field id="phone" label="Phone" required error={errors.phone?.message}>
          <Input id="phone" type="tel" className="h-10" placeholder="+91 98765 43210" aria-invalid={!!errors.phone} aria-describedby={err("phone")} {...register("phone")} />
        </Field>
      </div>
      <Field id="website" label="Website" error={errors.website?.message}>
        <Input id="website" className="h-10" placeholder="northwind.com" aria-invalid={!!errors.website} aria-describedby={err("website")} {...register("website")} />
      </Field>
      <Field id="address" label="Address" error={errors.address?.message}>
        <Textarea id="address" rows={2} placeholder="Street, city" aria-invalid={!!errors.address} aria-describedby={err("address")} {...register("address")} />
      </Field>
      <Field id="tags" label="Tags" error={errors.tags?.message}>
        <Controller
          control={control}
          name="tags"
          render={({ field }) => (
            <TagInput id="tags" value={field.value} onChange={field.onChange} invalid={!!errors.tags} describedBy={err("tags")} />
          )}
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
            />
          )}
        />
      </Field>

      <CustomFieldInputs fields={options.customFields} control={control} errors={errors.custom} initial={initialCustom} currency={options.currency} />

      <SubmitButton pending={isSubmitting}>{companyId ? "Save changes" : `Add ${w.company.oneLower}`}</SubmitButton>
    </form>
  );
}

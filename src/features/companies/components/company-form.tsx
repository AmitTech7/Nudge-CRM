"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { formBehavior } from "@/lib/forms";
import { OptionSelect, type Option } from "@/components/shared/option-select";
import { TagInput } from "@/components/shared/tag-input";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCompany, updateCompany } from "../actions";
import { companySchema, emptyCompany, type CompanyInput } from "../schemas";

export function CompanyForm({
  companyId,
  defaultValues = emptyCompany,
  ownerOptions,
  onDone,
}: {
  companyId?: string;
  defaultValues?: CompanyInput;
  ownerOptions: Option[];
  onDone: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CompanyInput>({
    resolver: zodResolver(companySchema),
    ...formBehavior,
    defaultValues,
  });

  const onSubmit = async (values: CompanyInput) => {
    const result = companyId ? await updateCompany(companyId, values) : await createCompany(values);
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof CompanyInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof CompanyInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="name" label="Company name" required error={errors.name?.message}>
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
              options={ownerOptions}
              noneLabel="Unassigned"
              placeholder="Choose an owner"
            />
          )}
        />
      </Field>

      <SubmitButton pending={isSubmitting}>{companyId ? "Save changes" : "Add company"}</SubmitButton>
    </form>
  );
}

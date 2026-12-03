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
import { createContact, updateContact } from "../actions";
import { contactSchema, contactSources, emptyContact, type ContactInput } from "../schemas";

export type ContactFormOptions = { companies: Option[]; owners: Option[] };

export function ContactForm({
  contactId,
  defaultValues = emptyContact,
  options,
  onDone,
}: {
  contactId?: string;
  defaultValues?: ContactInput;
  options: ContactFormOptions;
  onDone: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    ...formBehavior,
    defaultValues,
  });

  const onSubmit = async (values: ContactInput) => {
    const result = contactId ? await updateContact(contactId, values) : await createContact(values);
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof ContactInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof ContactInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="firstName" label="First name" required error={errors.firstName?.message}>
          <Input id="firstName" className="h-10" placeholder="Priya" autoComplete="off" aria-invalid={!!errors.firstName} aria-describedby={err("firstName")} {...register("firstName")} />
        </Field>
        <Field id="lastName" label="Last name" error={errors.lastName?.message}>
          <Input id="lastName" className="h-10" placeholder="Sharma" autoComplete="off" aria-invalid={!!errors.lastName} aria-describedby={err("lastName")} {...register("lastName")} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="email" label="Email" required error={errors.email?.message}>
          <Input id="email" type="email" className="h-10" placeholder="priya@example.com" autoComplete="off" aria-invalid={!!errors.email} aria-describedby={err("email")} {...register("email")} />
        </Field>
        <Field id="phone" label="Phone" required error={errors.phone?.message}>
          <Input id="phone" type="tel" className="h-10" placeholder="+91 98765 43210" autoComplete="off" aria-invalid={!!errors.phone} aria-describedby={err("phone")} {...register("phone")} />
        </Field>
      </div>
      <Field id="companyId" label="Company" error={errors.companyId?.message}>
        <Controller
          control={control}
          name="companyId"
          render={({ field }) => (
            <OptionSelect id="companyId" value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={options.companies} noneLabel="No company" placeholder="Choose a company" />
          )}
        />
      </Field>
      <Field id="source" label="Source" error={errors.source?.message}>
        <Controller
          control={control}
          name="source"
          render={({ field }) => (
            <OptionSelect
              id="source"
              value={field.value}
              onChange={(v) => field.onChange(v)}
              onBlur={field.onBlur}
              options={contactSources.map((s) => ({ value: s.value, label: s.label }))}
              noneLabel="Not set"
              placeholder="How did they find you?"
            />
          )}
        />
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
            <OptionSelect id="ownerId" value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={options.owners} noneLabel="Unassigned" placeholder="Choose an owner" />
          )}
        />
      </Field>

      <SubmitButton pending={isSubmitting}>{contactId ? "Save changes" : "Add contact"}</SubmitButton>
    </form>
  );
}

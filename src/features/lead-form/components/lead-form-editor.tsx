"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect, type Option } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { saveLeadForm } from "../actions";
import { leadFormSettingsSchema, type LeadFormSettingsInput } from "../schemas";

/** Settings → Lead form (admins): on/off, wording, message box and lead owner. */
export function LeadFormEditor({ defaultValues, owners }: { defaultValues: LeadFormSettingsInput; owners: Option[] }) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormSettingsInput>({ resolver: zodResolver(leadFormSettingsSchema), ...formBehavior, defaultValues });
  const run = useRegionAction();

  const onSubmit = async (values: LeadFormSettingsInput) => {
    const result = await run(() => saveLeadForm(values));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof LeadFormSettingsInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
  };

  const err = (name: keyof LeadFormSettingsInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid max-w-2xl gap-4">
      <RequiredLegend />
      <Controller
        control={control}
        name="enabled"
        render={({ field }) => (
          <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
            <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
            <span>
              <span className="font-medium">Form is live</span>
              <span className="block text-muted-foreground">Anyone with the link can send you their details.</span>
            </span>
          </label>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="heading" label="Heading" required error={errors.heading?.message}>
          <Input id="heading" className="h-10" placeholder="Get in touch" autoComplete="off" aria-invalid={!!errors.heading} aria-describedby={err("heading")} {...register("heading")} />
        </Field>
        <Field id="ownerId" label="Lead owner" error={errors.ownerId?.message}>
          <Controller
            control={control}
            name="ownerId"
            render={({ field }) => (
              <OptionSelect
                id="ownerId"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={owners}
                noneLabel="Workspace owner"
                placeholder="Workspace owner"
                invalid={!!errors.ownerId}
                describedBy={err("ownerId")}
              />
            )}
          />
        </Field>
      </div>

      <Field id="intro" label="Intro text" error={errors.intro?.message}>
        <Textarea id="intro" rows={2} placeholder="Tell us what you're looking for and we'll call you back." aria-invalid={!!errors.intro} aria-describedby={err("intro")} {...register("intro")} />
      </Field>

      <Field id="thankYou" label="Thank-you message" required error={errors.thankYou?.message}>
        <Textarea id="thankYou" rows={2} aria-invalid={!!errors.thankYou} aria-describedby={err("thankYou")} {...register("thankYou")} />
      </Field>

      <Controller
        control={control}
        name="askMessage"
        render={({ field }) => (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
            Show a &quot;Message&quot; box on the form
          </label>
        )}
      />

      <SubmitButton pending={isSubmitting} className="w-fit px-6">
        Save lead form
      </SubmitButton>
    </form>
  );
}

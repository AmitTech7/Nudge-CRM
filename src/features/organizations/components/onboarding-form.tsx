"use client";

import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { IndustrySelect } from "@/components/shared/industry-select";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { formBehavior } from "@/lib/forms";
import { createOrganizationAction } from "../actions";
import { onboardingSchema, type OnboardingInput } from "../schemas";

export function OnboardingForm({ defaultValues }: { defaultValues: Partial<OnboardingInput> }) {
  const router = useRouter();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    ...formBehavior,
    defaultValues: { name: defaultValues.name ?? "", industry: defaultValues.industry },
  });

  const onSubmit = async (values: OnboardingInput) => {
    const result = await createOrganizationAction(values);
    if (result.fieldErrors) {
      for (const [name, msgs] of Object.entries(result.fieldErrors)) {
        if (msgs?.[0]) setError(name as keyof OnboardingInput, { message: msgs[0] });
      }
    }
    if (result.ok) toast.success(result.message);
    else toast.error(result.message);
    if (result.redirectTo) {
      router.replace(result.redirectTo);
      router.refresh();
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <Field id="name" label="Business name" required error={errors.name?.message}>
        <Input
          id="name"
          autoComplete="organization"
          placeholder="Skyline Realty"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "name-error" : undefined}
          className="h-10"
          {...register("name")}
        />
      </Field>

      <Field id="industry" label="Industry" required error={errors.industry?.message}>
        <Controller
          control={control}
          name="industry"
          render={({ field }) => (
            <IndustrySelect
              id="industry"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              invalid={!!errors.industry}
              describedBy={errors.industry ? "industry-error" : undefined}
            />
          )}
        />
      </Field>

      <p className="text-xs text-muted-foreground">
        Your industry decides the pipelines, fields and reminders Nudge sets up for you.
      </p>

      <SubmitButton pending={isSubmitting}>Create workspace</SubmitButton>
    </form>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CheckCircle2, MailCheck } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { IndustrySelect } from "@/components/shared/industry-select";
import { registerAction } from "../actions";
import { registerSchema, type RegisterInput } from "../schemas";
import { Field, RequiredMark } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { formBehavior } from "@/lib/forms";
import { PasswordChecklist } from "./password-checklist";
import { PasswordInput } from "./password-input";

export function RegisterForm() {
  const router = useRouter();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    ...formBehavior,
    defaultValues: {
      fullName: "",
      businessName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const onSubmit = async (values: RegisterInput) => {
    const result = await registerAction(values);
    if (result.fieldErrors) {
      for (const [name, msgs] of Object.entries(result.fieldErrors)) {
        if (msgs?.[0]) setError(name as keyof RegisterInput, { message: msgs[0] });
      }
    }
    if (result.ok) {
      if (result.redirectTo) {
        toast.success(result.message);
        router.replace(result.redirectTo);
        router.refresh();
      } else {
        setSentTo(values.email);
      }
    } else {
      toast.error(result.message);
    }
  };

  const [password = "", confirmPassword = ""] = useWatch({
    control,
    name: ["password", "confirmPassword"],
  });
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword && !errors.confirmPassword;

  const describedBy = (name: keyof RegisterInput) =>
    errors[name] ? `${name}-error` : undefined;

  if (sentTo) {
    return (
      <div className="grid gap-4 rounded-xl border bg-card p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-6" />
        </span>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Check your inbox</h2>
          <p className="text-sm text-muted-foreground">
            We sent a confirmation link to <span className="font-medium text-foreground">{sentTo}</span>.
            Click it to activate your Nudge workspace.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Wrong email?{" "}
          <button type="button" className="text-primary hover:underline" onClick={() => setSentTo(null)}>
            Go back
          </button>{" "}
          · Already confirmed?{" "}
          <Link href="/login" className="text-primary hover:underline">
            Log in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="fullName" label="Full name" required error={errors.fullName?.message}>
          <Input
            id="fullName"
            autoComplete="name"
            placeholder="Priya Sharma"
            aria-invalid={!!errors.fullName}
            aria-describedby={describedBy("fullName")}
            className="h-10"
            {...register("fullName")}
          />
        </Field>
        <Field
          id="businessName"
          label="Business name"
          required
          error={errors.businessName?.message}
        >
          <Input
            id="businessName"
            autoComplete="organization"
            placeholder="Skyline Realty"
            aria-invalid={!!errors.businessName}
            aria-describedby={describedBy("businessName")}
            className="h-10"
            {...register("businessName")}
          />
        </Field>
      </div>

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
              describedBy={describedBy("industry")}
            />
          )}
        />
      </Field>

      <Field id="email" label="Work email" required error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@business.com"
          aria-invalid={!!errors.email}
          aria-describedby={describedBy("email")}
          className="h-10"
          {...register("email")}
        />
      </Field>

      <div className="grid gap-2">
        <div className="grid gap-4 sm:grid-cols-2">
          {/* No text error here — the checklist below shows exactly what's missing. */}
          <Field id="password" label="Password" required>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              aria-describedby="password-rules"
              className="h-10"
              {...register("password", { deps: ["confirmPassword"] })}
            />
          </Field>
          <Field
            id="confirmPassword"
            label="Confirm password"
            required
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={describedBy("confirmPassword")}
              className="h-10"
              {...register("confirmPassword")}
            />
            {passwordsMatch ? (
              <p className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-3.5" />
                Passwords match
              </p>
            ) : null}
          </Field>
        </div>
        <PasswordChecklist id="password-rules" value={password} />
      </div>

      <div className="grid gap-1.5">
        <Controller
          control={control}
          name="acceptTerms"
          render={({ field }) => (
            <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <Checkbox
                className="mt-0.5"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                aria-invalid={!!errors.acceptTerms}
                aria-describedby={describedBy("acceptTerms")}
              />
              <span>
                I agree to the{" "}
                <Link href="#" className="text-primary hover:underline">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="#" className="text-primary hover:underline">
                  Privacy Policy
                </Link>
                .
                <RequiredMark />
              </span>
            </label>
          )}
        />
        {errors.acceptTerms ? (
          <p id="acceptTerms-error" role="alert" className="text-xs text-destructive">
            {errors.acceptTerms.message}
          </p>
        ) : null}
      </div>

      <SubmitButton pending={isSubmitting}>Create account</SubmitButton>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

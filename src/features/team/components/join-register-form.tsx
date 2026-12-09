"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Mail, MailCheck } from "lucide-react";

import { Field, RequiredMark } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PasswordChecklist } from "@/features/auth/components/password-checklist";
import { PasswordInput } from "@/features/auth/components/password-input";
import { memberRegisterSchema, type MemberRegisterInput } from "@/features/auth/schemas";
import { formBehavior } from "@/lib/forms";
import { registerFromInvite } from "../actions";

/** Create an account from an invite: name + password; the email is the invited one. */
export function JoinRegisterForm({ token, email, loginHref }: { token: string; email: string; loginHref: string }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MemberRegisterInput>({
    resolver: zodResolver(memberRegisterSchema),
    ...formBehavior,
    defaultValues: { fullName: "", email, password: "", confirmPassword: "", acceptTerms: false },
  });

  const onSubmit = async (values: MemberRegisterInput) => {
    const result = await registerFromInvite(token, values);
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof MemberRegisterInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    if (result.redirectTo) {
      toast.success(result.message);
      router.replace(result.redirectTo);
      router.refresh();
    } else {
      setSent(true);
    }
  };

  const password = useWatch({ control, name: "password" }) ?? "";
  const err = (name: keyof MemberRegisterInput) => (errors[name] ? `${name}-error` : undefined);

  if (sent) {
    return (
      <div className="grid gap-3 rounded-xl border bg-card p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">Check your inbox</h2>
        <p className="text-sm text-muted-foreground">
          We sent a confirmation link to <span className="font-medium text-foreground">{email}</span>. Click it and you&apos;ll come
          straight back here to join.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <Field id="fullName" label="Your full name" required error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" placeholder="Priya Sharma" className="h-10" aria-invalid={!!errors.fullName} aria-describedby={err("fullName")} {...register("fullName")} />
      </Field>
      {/* The email comes from the invite (the server uses the invited one), so it isn't typed again. */}
      <p className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
        <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0">
          You&apos;ll log in with <span className="font-medium break-all">{email}</span>
        </span>
      </p>
      {errors.email?.message ? (
        <p role="alert" className="text-xs text-destructive">
          {errors.email.message}
        </p>
      ) : null}
      <div className="grid gap-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="password" label="Password" required>
            <PasswordInput id="password" autoComplete="new-password" className="h-10" aria-invalid={!!errors.password} aria-describedby="password-rules" {...register("password", { deps: ["confirmPassword"] })} />
          </Field>
          <Field id="confirmPassword" label="Confirm password" required error={errors.confirmPassword?.message}>
            <PasswordInput id="confirmPassword" autoComplete="new-password" className="h-10" aria-invalid={!!errors.confirmPassword} aria-describedby={err("confirmPassword")} {...register("confirmPassword")} />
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
                aria-describedby={err("acceptTerms")}
              />
              <span>
                I agree to the Terms of Service and Privacy Policy.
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
      <SubmitButton pending={isSubmitting}>Create account and join</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={loginHref} className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

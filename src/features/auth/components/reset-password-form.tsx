"use client";

import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { formBehavior } from "@/lib/forms";
import { resetPasswordAction } from "../actions";
import { resetPasswordSchema, type ResetPasswordInput } from "../schemas";
import { PasswordChecklist } from "./password-checklist";
import { PasswordInput } from "./password-input";

export function ResetPasswordForm() {
  const router = useRouter();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    ...formBehavior,
    defaultValues: { password: "", confirmPassword: "" },
  });

  const [password = "", confirmPassword = ""] = useWatch({ control, name: ["password", "confirmPassword"] });
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword && !errors.confirmPassword;

  const onSubmit = async (values: ResetPasswordInput) => {
    const result = await resetPasswordAction(values);
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof ResetPasswordInput, { message: msgs[0] });
    }
    if (!result.ok) {
      toast.error(result.message);
      if (result.redirectTo) router.replace(result.redirectTo);
      return;
    }
    toast.success(result.message);
    router.replace(result.redirectTo ?? "/login");
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <div className="grid gap-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="password" label="New password" required error={errors.password?.message === "Password doesn't meet all the requirements" ? undefined : errors.password?.message}>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              aria-describedby="password-rules"
              className="h-10"
              {...register("password", { deps: ["confirmPassword"] })}
            />
          </Field>
          <Field id="confirmPassword" label="Confirm new password" required error={errors.confirmPassword?.message}>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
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
      <SubmitButton pending={isSubmitting}>Update password</SubmitButton>
    </form>
  );
}

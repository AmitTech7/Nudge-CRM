"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { loginAction } from "../actions";
import { loginSchema, type LoginInput } from "../schemas";
import { Field } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { formBehavior } from "@/lib/forms";
import { PasswordInput } from "./password-input";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const errorParam = searchParams.get("error");
  const resetParam = searchParams.get("reset");

  useEffect(() => {
    if (errorParam === "confirm_failed") {
      toast.error("That confirmation link is invalid or has expired. Try logging in or register again.");
    }
  }, [errorParam]);

  useEffect(() => {
    if (resetParam === "success") {
      toast.success("Password updated — log in with your new password.");
    }
  }, [resetParam]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    ...formBehavior,
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginInput) => {
    const result = await loginAction(values, next);
    if (result.fieldErrors) {
      for (const [name, msgs] of Object.entries(result.fieldErrors)) {
        if (msgs?.[0]) setError(name as keyof LoginInput, { message: msgs[0] });
      }
    }
    if (result.ok) {
      toast.success(result.message);
      if (result.redirectTo) {
        router.replace(result.redirectTo);
        router.refresh();
      }
    } else {
      toast.error(result.message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <Field id="email" label="Email" required error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@business.com"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          className="h-10"
          {...register("email")}
        />
      </Field>

      <Field
        id="password"
        label="Password"
        required
        error={errors.password?.message}
        aside={
          <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-primary">
            Forgot password?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
          className="h-10"
          {...register("password")}
        />
      </Field>

      <SubmitButton pending={isSubmitting}>Log in</SubmitButton>

      <p className="text-center text-sm text-muted-foreground">
        New to Nudge?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

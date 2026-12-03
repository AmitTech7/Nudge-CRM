"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authService } from "@/lib/auth/auth-service";
import { RECOVERY_COOKIE } from "@/lib/auth/exchange-link";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "./schemas";

export type ActionResult = {
  ok: boolean;
  message: string;
  redirectTo?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const INVALID = "Please fix the highlighted fields.";

/** Only allow same-site relative paths to prevent open redirects. */
function safeNext(next: unknown): string | undefined {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
    ? next
    : undefined;
}

export async function loginAction(input: unknown, next?: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: INVALID,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }
  const result = await authService.signIn(parsed.data);
  if (result.ok) result.redirectTo = safeNext(next) ?? result.redirectTo;
  return result;
}

export async function registerAction(input: unknown): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: INVALID,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }
  return authService.signUp(parsed.data);
}

export async function logoutAction() {
  await authService.signOut();
  redirect("/login");
}

/** Same message whether or not the account exists, so emails can't be probed. */
const RESET_SENT = "If an account exists for that email, we've sent a reset link.";

export async function requestPasswordResetAction(input: unknown): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const result = await authService.sendPasswordReset(parsed.data.email.toLowerCase());
  if (result.ok) return { ok: true, message: RESET_SENT };
  if (result.rateLimited) {
    return { ok: false, message: "Too many requests. Please wait a minute and try again." };
  }
  return { ok: false, message: "We couldn't send the email right now. Please try again in a moment." };
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  // Only a session that came from a reset email may set a new password here.
  const cookieStore = await cookies();
  const user = await authService.getUser();
  if (!user || !cookieStore.get(RECOVERY_COOKIE)) {
    return {
      ok: false,
      message: "Your reset link has expired. Please request a new one.",
      redirectTo: "/forgot-password?error=link_expired",
    };
  }

  const result = await authService.updatePassword(parsed.data.password);
  if (!result.ok) return { ok: false, message: result.message, fieldErrors: { password: [result.message] } };

  cookieStore.delete(RECOVERY_COOKIE);
  await authService.signOut();
  return { ok: true, message: "Password updated. Log in with your new password.", redirectTo: "/login?reset=success" };
}

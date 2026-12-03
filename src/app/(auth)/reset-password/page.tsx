import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { RECOVERY_COOKIE } from "@/lib/auth/exchange-link";
import { authService } from "@/lib/auth/auth-service";

export const metadata: Metadata = { title: "Set a new password" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" />}>
      <ResetPassword />
    </Suspense>
  );
}

/** Only reachable with a recovery session from a reset email (see /auth/callback). */
async function ResetPassword() {
  const [user, cookieStore] = await Promise.all([authService.getUser(), cookies()]);
  if (!user || !cookieStore.get(RECOVERY_COOKIE)) redirect("/forgot-password?error=link_expired");

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
        <p className="text-sm text-muted-foreground">
          For <span className="font-medium text-foreground">{user.email}</span>. Use a strong password you don&apos;t use anywhere else.
        </p>
      </div>
      <ResetPasswordForm />
    </div>
  );
}

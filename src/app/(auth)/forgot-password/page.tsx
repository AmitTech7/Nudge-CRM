import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ForgotPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Forgot your password?</h1>
        <p className="text-sm text-muted-foreground">
          Enter the email you use for Nudge and we&apos;ll send you a link to set a new password.
        </p>
      </div>
      <Suspense fallback={null}>
        <ExpiredLinkNotice searchParams={searchParams} />
      </Suspense>
      <ForgotPasswordForm />
      <Link href="/login" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back to log in
      </Link>
    </div>
  );
}

async function ExpiredLinkNotice({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  if (error !== "link_expired") return null;
  return (
    <div role="alert" className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm">
      <Clock className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <p>
        That reset link has expired, was already used, or was opened in a different browser from the one you asked
        in. Enter your email below to get a new one, and open it on this device.
      </p>
    </div>
  );
}

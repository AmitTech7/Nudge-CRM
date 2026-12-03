import type { Metadata } from "next";
import { RegisterForm } from "@/features/auth/components/register-form";

export const metadata: Metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Start your 14-day free trial
        </h1>
        <p className="text-sm text-muted-foreground">
          No credit card required. Set up your workspace in under 2 minutes.
        </p>
      </div>
      <RegisterForm />
    </div>
  );
}

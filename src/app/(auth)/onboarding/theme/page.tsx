import { can } from "@/lib/permissions";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoUploader } from "@/features/organizations/components/logo-uploader";
import { ThemePicker } from "@/features/organizations/components/theme-picker";
import { requireOrganization } from "@/features/organizations/queries";
import { toThemeChoice } from "@/lib/themes";

export const metadata: Metadata = { title: "Add your logo and colours" };

export default function OnboardingThemePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm font-medium text-primary">Step 2 of 2</p>
        <h1 className="text-2xl font-semibold tracking-tight">Add your logo and colours</h1>
        <p className="text-sm text-muted-foreground">
          Your logo and colours appear across your workspace for everyone on your team. Both are optional — you can change them anytime in Settings.
        </p>
      </div>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-muted" />}>
        <ThemeStep />
      </Suspense>
      <Link href="/dashboard" className="inline-block text-sm text-muted-foreground hover:text-foreground hover:underline">
        Skip for now
      </Link>
    </div>
  );
}

async function ThemeStep() {
  const { organization, role, logoUrl } = await requireOrganization();
  if (!can(role, "update", "workspace")) redirect("/dashboard");

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-sm font-medium">Business logo</h2>
        <LogoUploader organizationId={organization.id} organizationName={organization.name} currentUrl={logoUrl} />
      </section>
      <section className="space-y-3">
        <ThemePicker
          defaultValue={{
            preset: toThemeChoice(organization.themePreset),
            color: organization.themeColor,
          }}
          submitLabel="Save and continue"
          redirectTo="/dashboard"
        />
      </section>
    </div>
  );
}

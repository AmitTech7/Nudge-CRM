import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { ImageOff, Lock } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CurrencyForm } from "@/features/organizations/components/currency-form";
import { LogoUploader } from "@/features/organizations/components/logo-uploader";
import { ThemePicker } from "@/features/organizations/components/theme-picker";
import { requireOrganization } from "@/features/organizations/queries";
import { StageBadge } from "@/features/pipelines/components/stage-badge";
import { StageEditor } from "@/features/pipelines/components/stage-editor";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { stageKindLabel } from "@/features/pipelines/schemas";
import { can } from "@/lib/permissions";
import { currencies, DEFAULT_CURRENCY, type CurrencyCode } from "@/lib/currencies";
import { resolveTheme, themePresets, toThemeChoice, type ThemeInput, type ThemePresetId } from "@/lib/themes";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage how your workspace looks and works." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <div className="space-y-6">
          <LogoSettings />
          <Appearance />
          <PipelineSettings />
          <CurrencySettings />
        </div>
      </Suspense>
    </div>
  );
}

async function LogoSettings() {
  const { organization, role, logoUrl } = await requireOrganization();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Logo</CardTitle>
        <CardDescription>
          Shown in the sidebar for everyone in {organization.name}. It&apos;s private to your workspace — other businesses can&apos;t see it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {can(role, "update", "workspace") ? (
          <LogoUploader organizationId={organization.id} organizationName={organization.name} currentUrl={logoUrl} />
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {logoUrl ? (
              <Image src={logoUrl} alt={`${organization.name} logo`} width={160} height={64} unoptimized className="max-h-12 w-auto max-w-[160px] object-contain" />
            ) : (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground"><ImageOff className="size-4" /> No logo yet</span>
            )}
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can change the logo.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

async function Appearance() {
  const { organization, role } = await requireOrganization();
  const current: ThemeInput = {
    preset: toThemeChoice(organization.themePreset),
    color: organization.themeColor,
  };
  const label =
    current.preset === "custom"
      ? `Custom (${current.color})`
      : themePresets[current.preset as ThemePresetId].label;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Your workspace colours. Everyone in {organization.name} sees this theme; light/dark mode stays a personal choice.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {can(role, "update", "workspace") ? (
          <ThemePicker defaultValue={current} />
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span
              className="size-8 rounded-full bg-(--swatch) ring-1 ring-black/10"
              style={{ "--swatch": resolveTheme(current.preset, current.color).light.primary } as React.CSSProperties}
              aria-hidden
            />
            <span>
              Current theme: <strong className="font-medium">{label}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can change the theme.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

async function PipelineSettings() {
  const { organization, role } = await requireOrganization();
  const pipeline = await getDefaultPipeline(organization.id);
  const stages = pipeline?.stages ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline stages</CardTitle>
        <CardDescription>
          The columns on your deals board, in order. Keep at least one in-progress, one won and one lost stage.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {can(role, "update", "pipeline") ? (
          <StageEditor stages={stages} />
        ) : (
          <div className="space-y-3 text-sm">
            <ol className="flex flex-wrap gap-2">
              {stages.map((s) => (
                <li key={s.id} title={stageKindLabel(s.kind)}>
                  <StageBadge name={s.name} color={s.color} />
                </li>
              ))}
            </ol>
            <p className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can change the stages.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

async function CurrencySettings() {
  const { organization, role } = await requireOrganization();
  const known = currencies.find((c) => c.code === organization.currency);
  const current: CurrencyCode = known?.code ?? DEFAULT_CURRENCY;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Currency</CardTitle>
        <CardDescription>Used for deal values and totals across {organization.name}.</CardDescription>
      </CardHeader>
      <CardContent>
        {can(role, "update", "workspace") ? (
          <CurrencyForm defaultValue={current} />
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Current currency: <strong className="font-medium">{known ? `${known.code} — ${known.label}` : organization.currency}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can change the currency.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { ImageOff, Lock } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CurrencyForm } from "@/features/organizations/components/currency-form";
import { LabelsForm } from "@/features/organizations/components/labels-form";
import { LogoUploader } from "@/features/organizations/components/logo-uploader";
import { ThemePicker } from "@/features/organizations/components/theme-picker";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { labelEntities } from "@/lib/labels";
import { StageBadge } from "@/features/pipelines/components/stage-badge";
import { StageEditor } from "@/features/pipelines/components/stage-editor";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { stageKindLabel } from "@/features/pipelines/schemas";
import { can } from "@/lib/permissions";
import { currencies, DEFAULT_CURRENCY, type CurrencyCode } from "@/lib/currencies";
import { parsePage } from "@/lib/list-params";
import { CountryCodeForm } from "@/features/templates/components/country-code-form";
import { TemplatesSettings } from "@/features/templates/components/templates-settings";
import { LeadFormSettings } from "@/features/lead-form/components/lead-form-settings";
import { CustomFieldsSettings, parseFieldsTab } from "@/features/custom-fields/components/custom-fields-settings";
import { TeamSettings } from "@/features/team/components/team-settings";
import { resolveTheme, themePresets, toThemeChoice, type ThemeInput, type ThemePresetId } from "@/lib/themes";

export const metadata: Metadata = { title: "Settings" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage how your workspace looks and works." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <div className="space-y-6">
          <LogoSettings />
          <Appearance />
          <TeamCard />
          <PipelineSettings />
          <CustomFieldSettingsCard searchParams={searchParams} />
          <WordsSettings />
          <CurrencySettings />
          <MessageTemplateSettings searchParams={searchParams} />
          <WhatsAppSettings />
          <LeadFormCard />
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

async function TeamCard() {
  const { organization, role, user } = await requireOrganization();
  return (
    <Card id="team">
      <CardHeader>
        <CardTitle>Team</CardTitle>
        <CardDescription>Everyone who works in {organization.name}. Invite people with a link and choose what they can do.</CardDescription>
      </CardHeader>
      <CardContent>
        <TeamSettings organizationId={organization.id} role={role} userId={user.id} />
      </CardContent>
    </Card>
  );
}

async function PipelineSettings() {
  const [{ organization, role }, w] = await Promise.all([requireOrganization(), getWords()]);
  const pipeline = await getDefaultPipeline(organization.id);
  const stages = pipeline?.stages ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline stages</CardTitle>
        <CardDescription>
          The columns on your {w.deal.manyLower} board, in order. Keep at least one in-progress, one won and one lost stage.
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

async function CustomFieldSettingsCard({ searchParams }: { searchParams: SearchParams }) {
  const [{ organization, role }, sp] = await Promise.all([requireOrganization(), searchParams]);
  const templatesPage = parsePage(sp, "templatesPage");
  return (
    <Card id="custom-fields">
      <CardHeader>
        <CardTitle>Custom fields</CardTitle>
        <CardDescription>
          Extra details your team fills in, like a budget, a preferred area or a travel date. They show in the add and edit forms,
          on detail pages and in CSV files.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CustomFieldsSettings
          organizationId={organization.id}
          role={role}
          entity={parseFieldsTab(sp)}
          keepParams={{ templatesPage: templatesPage > 1 ? String(templatesPage) : undefined }}
        />
      </CardContent>
    </Card>
  );
}

async function WordsSettings() {
  const { organization, role } = await requireOrganization();
  const { labels } = organization;
  return (
    <Card id="words">
      <CardHeader>
        <CardTitle>Words we use</CardTitle>
        <CardDescription>
          Call things what your business calls them, like Clients instead of Contacts or Trips instead of Deals. The new words
          show everywhere in {organization.name}: menus, buttons, lists, the timeline and CSV files.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {can(role, "update", "workspace") ? (
          <LabelsForm defaultValue={labels} />
        ) : (
          <div className="space-y-3 text-sm">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {labelEntities.map((entity) => (
                <li key={entity}>
                  <strong className="font-medium">{labels[entity].one}</strong> / {labels[entity].many}
                </li>
              ))}
            </ul>
            <p className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can change these words.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

async function CurrencySettings() {
  const [{ organization, role }, w] = await Promise.all([requireOrganization(), getWords()]);
  const known = currencies.find((c) => c.code === organization.currency);
  const current: CurrencyCode = known?.code ?? DEFAULT_CURRENCY;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Currency</CardTitle>
        <CardDescription>Used for {w.deal.oneLower} values and totals across {organization.name}.</CardDescription>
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

async function MessageTemplateSettings({ searchParams }: { searchParams: SearchParams }) {
  const [{ organization, role }, sp, w] = await Promise.all([requireOrganization(), searchParams, getWords()]);
  return (
    <Card id="templates">
      <CardHeader>
        <CardTitle>Message templates</CardTitle>
        <CardDescription>
          Ready-made WhatsApp and email messages for your team. Pick one from the Message button on {w.contact.aOne} or {w.deal.oneLower}, and the
          client&apos;s details fill in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TemplatesSettings organizationId={organization.id} role={role} page={parsePage(sp, "templatesPage")} />
      </CardContent>
    </Card>
  );
}

async function WhatsAppSettings() {
  const { organization, role } = await requireOrganization();
  return (
    <Card>
      <CardHeader>
        <CardTitle>WhatsApp</CardTitle>
        <CardDescription>WhatsApp links need the country code. Nudge adds this one to numbers saved without it.</CardDescription>
      </CardHeader>
      <CardContent>
        {can(role, "update", "workspace") ? (
          <CountryCodeForm defaultValue={organization.whatsappCountryCode} />
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Default country code:{" "}
              <strong className="font-medium">{organization.whatsappCountryCode ? `+${organization.whatsappCountryCode}` : "not set"}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can change it.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

async function LeadFormCard() {
  const [{ organization, role }, w] = await Promise.all([requireOrganization(), getWords()]);
  return (
    <Card id="lead-form">
      <CardHeader>
        <CardTitle>Lead form</CardTitle>
        <CardDescription>
          A simple form for your website, WhatsApp or Instagram. Each enquiry becomes {w.contact.aOne}, {w.deal.aOne} in your first stage and a
          follow-up task for today.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LeadFormSettings organizationId={organization.id} role={role} />
      </CardContent>
    </Card>
  );
}

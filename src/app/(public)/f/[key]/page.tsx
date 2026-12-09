import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { FileQuestion } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { PublicLeadForm } from "@/features/lead-form/components/public-lead-form";
import { getPublicLeadForm } from "@/features/lead-form/queries";
import { resolveTheme, themeCss } from "@/lib/themes";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contact form", robots: { index: false, follow: false } };

type Props = {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Public lead form: /f/<key>. `?embed=1` shows only the form, for an iframe on another site. */
export default function PublicLeadFormPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <LeadFormPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LeadFormPage({ params, searchParams }: Props) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const embed = sp.embed === "1";
  const form = await getPublicLeadForm(key);

  if (!form) {
    return (
      <Shell embed={embed}>
        <div className="grid justify-items-center gap-3 py-10 text-center">
          <FileQuestion className="size-10 text-muted-foreground" aria-hidden />
          <h1 className="text-lg font-semibold">This form isn&apos;t available</h1>
          <p className="max-w-sm text-sm text-muted-foreground">The link may have changed, or the business has turned the form off.</p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell embed={embed}>
      <style>{themeCss(resolveTheme(form.themePreset, form.themeColor))}</style>
      <header className="mb-6 grid gap-3">
        <div className="flex items-center gap-2.5">
          {form.logoUrl ? (
            // unoptimized: short-lived signed URL
            <Image src={form.logoUrl} alt={`${form.businessName} logo`} width={80} height={40} unoptimized className="h-10 w-auto max-w-20 object-contain" />
          ) : null}
          <p className="font-medium text-muted-foreground">{form.businessName}</p>
        </div>
        <h1 className="text-2xl font-semibold">{form.heading}</h1>
        {form.intro ? <p className="whitespace-pre-line text-muted-foreground">{form.intro}</p> : null}
      </header>
      <PublicLeadForm formKey={key} askMessage={form.askMessage} thankYou={form.thankYou} />
    </Shell>
  );
}

function Shell({ embed, children }: { embed: boolean; children: React.ReactNode }) {
  return (
    <main className={cn("flex min-h-svh items-start justify-center", embed ? "p-4" : "bg-muted/40 p-4 sm:items-center sm:p-10")}>
      <div className={cn("relative w-full max-w-lg", !embed && "rounded-2xl border bg-background p-6 shadow-sm sm:p-8")}>
        {children}
        {embed ? null : (
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Powered by{" "}
            <a href="/" target="_blank" rel="noopener" className="font-semibold text-foreground/80 hover:text-primary hover:underline">
              Nudge
            </a>
          </p>
        )}
      </div>
    </main>
  );
}

function FormSkeleton() {
  return (
    <main className="flex min-h-svh items-start justify-center bg-muted/40 p-4 sm:items-center sm:p-10" aria-busy>
      <div className="grid w-full max-w-lg gap-4 rounded-2xl border bg-background p-6 sm:p-8">
        <span className="sr-only" role="status">Loading form…</span>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-24" />
        <Skeleton className="h-10" />
      </div>
    </main>
  );
}

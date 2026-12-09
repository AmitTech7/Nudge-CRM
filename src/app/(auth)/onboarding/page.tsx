import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/features/auth/get-current-user";
import { OnboardingForm } from "@/features/organizations/components/onboarding-form";
import { getCurrentMembership } from "@/features/organizations/queries";
import { acceptMyInvite } from "@/features/team/actions";
import { JoinButton } from "@/features/team/components/join-button";
import { getMyPendingInvite } from "@/features/team/queries";
import { roleLabel } from "@/features/team/schemas";

export const metadata: Metadata = { title: "Set up your workspace" };

export default function OnboardingPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm font-medium text-primary">Step 1 of 2</p>
        <h1 className="text-2xl font-semibold tracking-tight">Set up your workspace</h1>
        <p className="text-sm text-muted-foreground">
          Confirm your business details — you can change them later in settings.
        </p>
      </div>
      <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-muted" />}>
        <Onboarding />
      </Suspense>
    </div>
  );
}

async function Onboarding() {
  const user = await requireUser();
  if (await getCurrentMembership(user.id)) redirect("/dashboard");

  const invite = await getMyPendingInvite();

  return (
    <div className="space-y-6">
      {invite ? (
        <section aria-labelledby="pending-invite" className="grid gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
          <div className="space-y-1">
            <h2 id="pending-invite" className="font-semibold">
              You&apos;re invited to join {invite.businessName}
            </h2>
            <p className="text-sm text-muted-foreground">
              Join as {roleLabel(invite.role)} to work in their workspace, instead of creating your own below.
            </p>
          </div>
          <JoinButton join={acceptMyInvite.bind(null, invite.id)} label={`Join ${invite.businessName}`} />
        </section>
      ) : null}
      <OnboardingForm
        defaultValues={{ name: user.signup.businessName, industry: user.signup.industry }}
      />
    </div>
  );
}

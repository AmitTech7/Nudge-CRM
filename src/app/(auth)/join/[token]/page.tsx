import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, LogOut, Users } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { logoutAction } from "@/features/auth/actions";
import { getCurrentMembership } from "@/features/organizations/queries";
import { acceptInvite } from "@/features/team/actions";
import { JoinButton } from "@/features/team/components/join-button";
import { JoinRegisterForm } from "@/features/team/components/join-register-form";
import { getInvitePreview } from "@/features/team/queries";
import { joinPath, roleLabel, TOKEN_RE } from "@/features/team/schemas";
import { authService } from "@/lib/auth/auth-service";

export const metadata: Metadata = { title: "Join your team", robots: { index: false } };

type Params = Promise<{ token: string }>;

export default function JoinPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<JoinSkeleton />}>
      <Join params={params} />
    </Suspense>
  );
}

async function Join({ params }: { params: Params }) {
  const { token } = await params;
  const invite = TOKEN_RE.test(token) ? await getInvitePreview(token) : null;

  if (!invite || invite.status !== "valid") {
    const reason = !invite
      ? "This invite link doesn't work. Check that you copied all of it."
      : invite.status === "used"
        ? "This invite link has already been used."
        : "This invite link has expired.";
    return (
      <Notice title="This link can't be used" text={`${reason} Ask the person who invited you for a new link.`}>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Go to log in
        </Link>
      </Notice>
    );
  }

  const heading = (
    <div className="space-y-1">
      <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden>
        <Users className="size-5" />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">Join {invite.businessName} on Nudge</h1>
      <p className="text-sm text-muted-foreground">
        You&apos;re invited as <span className="font-medium text-foreground">{roleLabel(invite.role)}</span> with{" "}
        <span className="font-medium text-foreground">{invite.email}</span>.
      </p>
    </div>
  );

  const user = await authService.getUser();
  const loginHref = `/login?next=${encodeURIComponent(joinPath(token))}`;

  if (!user) {
    return (
      <div className="space-y-6">
        {heading}
        <JoinRegisterForm token={token} email={invite.email} loginHref={loginHref} />
      </div>
    );
  }

  const membership = await getCurrentMembership(user.id);
  const signedInAs = (user.email ?? "").toLowerCase();

  // Invites are never made for people already on the team, so a membership here is another workspace.
  if (membership) {
    return (
      <Notice
        title="This account already has a workspace"
        text={
          signedInAs === invite.email
            ? `${invite.email} already belongs to ${membership.organization.name}. An account can be in one workspace, so ask ${invite.businessName} to invite a different email.`
            : `You're logged in as ${user.email}, which already belongs to ${membership.organization.name}. Log out and sign up or log in with ${invite.email}.`
        }
      >
        <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
          Open my dashboard
        </Link>
        <LogoutButton />
      </Notice>
    );
  }

  if (signedInAs !== invite.email) {
    return (
      <Notice title="Wrong account" text={`You're logged in as ${user.email}, but this invite is for ${invite.email}. Log out, then open the link again.`}>
        <LogoutButton />
      </Notice>
    );
  }

  return (
    <div className="space-y-6">
      {heading}
      <JoinButton join={acceptInvite.bind(null, token)} label={`Join ${invite.businessName}`} />
    </div>
  );
}

function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="outline">
        <LogOut aria-hidden /> Log out
      </Button>
    </form>
  );
}

function Notice({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <span className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
        <CircleAlert className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function JoinSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="size-10 rounded-lg" />
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

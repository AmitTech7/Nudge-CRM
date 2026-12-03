import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Handshake, Rocket, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganization } from "@/features/organizations/queries";
import { DueTodayCard } from "@/features/tasks/components/due-today-card";
import { listMyDueTasks } from "@/features/tasks/queries";
import { getIndustryLabel } from "@/lib/site-config";
import { getUserToday } from "@/lib/user-today";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-muted" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const [{ user, organization, role }, today] = await Promise.all([requireOrganization(), getUserToday()]);
  const due = await listMyDueTasks({ organizationId: organization.id, userId: user.id, today });
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Welcome, {firstName} 👋</h1>
        <p className="mt-1 text-muted-foreground">You&apos;re signed in to {organization.name}.</p>
      </div>

      <DueTodayCard rows={due.rows} total={due.total} today={today} />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="size-5" />
            </span>
            <CardTitle>{organization.name}</CardTitle>
            <CardDescription>Your workspace</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2 text-sm">
            Industry: <Badge variant="secondary">{getIndustryLabel(organization.industry)}</Badge>
            <span className="text-muted-foreground">·</span>
            Your role: <Badge>{role === "admin" ? "Admin" : "Staff"}</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <Rocket className="size-5" />
            </span>
            <CardTitle>Get started</CardTitle>
            <CardDescription>
              Add the people you work with, track deals on the board and let Nudge remind you when to follow up.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/contacts" className={buttonVariants({ size: "lg" })}>
              <Users /> Contacts
            </Link>
            <Link href="/deals" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Handshake /> Deals
            </Link>
            <Link href="/companies" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Building2 /> Companies
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

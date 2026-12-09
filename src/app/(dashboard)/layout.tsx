import { cache, Suspense } from "react";
import { AppNav, type NavBadge } from "@/components/shared/app-nav";
import { MobileNav } from "@/components/shared/mobile-nav";
import { OrgBrand, OrgBrandSkeleton } from "@/components/shared/org-brand";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { SidebarFromCookie } from "@/components/shared/sidebar/sidebar-state";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { TimezoneCookie } from "@/components/shared/timezone-cookie";
import { UserMenu } from "@/features/auth/components/user-menu";
import { OrgTheme } from "@/features/organizations/components/org-theme";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { WordsProvider } from "@/components/shared/words-provider";
import { listMyBookingsToday } from "@/features/bookings/queries";
import { countTasks } from "@/features/tasks/queries";
import { getUserTimeZone, getUserToday } from "@/lib/user-today";

/** App shell for every signed-in page: sidebar (md+), top bar, content. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  // Business logo (or initials) + name.
  const brand = (className?: string) => (
    <Suspense fallback={<OrgBrandSkeleton className={className} />}>
      <WorkspaceBrand className={className} />
    </Suspense>
  );

  const sidebar = {
    brand: brand("px-2"),
    nav: (
      <Suspense fallback={<AppNav />}>
        <NavWithBadges />
      </Suspense>
    ),
    footer: (
      <p className="px-2 text-xs text-muted-foreground group-data-[collapsed=true]/sidebar:text-center">
        <span className="group-data-[collapsed=true]/sidebar:sr-only">Powered by </span>
        <span className="font-semibold text-foreground/80">
          <span className="group-data-[collapsed=true]/sidebar:hidden">Nudge</span>
          <span className="hidden group-data-[collapsed=true]/sidebar:inline" aria-hidden>N</span>
        </span>
      </p>
    ),
  };

  return (
    // The workspace's words ("Client" instead of "Contact") for every Client Component in the app.
    <Suspense fallback={null}>
      <WordsScope>
        <div className="flex min-h-svh">
          {/* Workspace brand colours (per organization) */}
          <Suspense fallback={null}>
            <OrgTheme />
          </Suspense>
          <TimezoneCookie />
          <Suspense fallback={<AppSidebar defaultCollapsed={false} {...sidebar} />}>
            <SidebarFromCookie {...sidebar} />
          </Suspense>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
              <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-2 md:hidden">
                  <Suspense fallback={<MobileNav brand={brand()} />}>
                    <NavWithBadges mobile brand={brand()} />
                  </Suspense>
                  {brand()}
                </div>
                <div className="hidden md:block" />
                <div className="flex items-center gap-2">
                  <ThemeToggle />
                  <Suspense fallback={<div className="h-10 w-32 animate-pulse rounded-full bg-muted" />}>
                    <ProfileMenu />
                  </Suspense>
                </div>
              </div>
            </header>
            <main className="w-full min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
          </div>
        </div>
      </WordsScope>
    </Suspense>
  );
}

/**
 * Starts loading the words without waiting for them (it reads the session, so it sits inside <Suspense>);
 * each Client Component that needs them waits behind its own boundary.
 */
function WordsScope({ children }: { children: React.ReactNode }) {
  return <WordsProvider words={getWords()}>{children}</WordsProvider>;
}

/**
 * Live nav counts — "Tasks": my overdue + due-today tasks; "Calendar": my bookings still to go today.
 * Cached per request (desktop + mobile nav share it).
 */
const loadNavBadges = cache(async (): Promise<Record<string, NavBadge>> => {
  const [{ user, organization }, today, timeZone] = await Promise.all([requireOrganization(), getUserToday(), getUserTimeZone()]);
  const scope = { organizationId: organization.id, userId: user.id, today };
  const [counts, bookings] = await Promise.all([
    countTasks(scope, { assignee: "", q: "" }),
    listMyBookingsToday({ ...scope, timeZone }),
  ]);
  const due = counts.overdue + counts.today;
  const toGo = bookings.filter((b) => b.status === "scheduled").length;
  return {
    "/calendar": { count: toGo, label: `${toGo} booking${toGo === 1 ? "" : "s"} today` },
    "/tasks": {
      count: due,
      urgent: counts.overdue > 0,
      label: counts.overdue ? `${due} due, ${counts.overdue} overdue` : `${due} due today`,
    },
  };
});

async function NavWithBadges({ mobile = false, brand }: { mobile?: boolean; brand?: React.ReactNode }) {
  const badges = await loadNavBadges();
  return mobile ? <MobileNav brand={brand} badges={badges} /> : <AppNav badges={badges} />;
}

async function WorkspaceBrand({ className }: { className?: string }) {
  const { organization, logoUrl } = await requireOrganization();
  return <OrgBrand name={organization.name} logoUrl={logoUrl} className={className} />;
}

async function ProfileMenu() {
  const { user, role } = await requireOrganization();
  return <UserMenu name={user.fullName} email={user.email} role={role} />;
}

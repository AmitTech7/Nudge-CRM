import Link from "next/link";
import { ArrowRight, CalendarCheck, Sparkles, TrendingUp, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/lib/site-config";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[32rem] max-w-4xl rounded-full bg-primary/20 blur-3xl"
      />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2">
        <div className="space-y-6">
          <Badge variant="secondary" className="gap-1.5">
            <Sparkles className="size-3" />
            Built for service businesses
          </Badge>
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            {siteConfig.tagline}
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            Nudge brings your leads, clients, bookings, follow-ups and invoices into
            one simple workspace — tailored for real estate, travel, retail, service
            providers and logistics teams.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/register" className={cn(buttonVariants(), "h-11 px-5 text-base")}>
              Start free trial
              <ArrowRight />
            </Link>
            <Link
              href="/#features"
              className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5 text-base")}
            >
              See features
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">
            14-day free trial · No credit card required
          </p>
        </div>

        <DashboardMock />
      </div>
    </section>
  );
}

function DashboardMock() {
  const stats = [
    { label: "Active clients", value: "1,284", icon: Users },
    { label: "Bookings this week", value: "86", icon: CalendarCheck },
    { label: "Revenue (MTD)", value: "$42.6k", icon: TrendingUp },
  ];
  const followUps = [
    { name: "Aarav Mehta", note: "Site visit — 3BHK, Palm Heights", tag: "Real estate", time: "10:30" },
    { name: "Sara Khan", note: "Passport expires in 30 days", tag: "Travel", time: "12:00" },
    { name: "Northwind Traders", note: "Shipment #4821 cleared customs", tag: "Logistics", time: "14:15" },
    { name: "Leo Fernandes", note: "AC service due — repeat visit", tag: "Services", time: "16:45" },
  ];

  return (
    <div aria-hidden className="relative rounded-2xl border bg-card p-4 shadow-2xl shadow-primary/10 sm:p-6">
      <div className="mb-4 flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-red-400" />
        <span className="size-2.5 rounded-full bg-amber-400" />
        <span className="size-2.5 rounded-full bg-emerald-400" />
        <span className="ml-3 text-xs text-muted-foreground">app.nudge.crm / dashboard</span>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-background p-3">
            <s.icon className="mb-2 size-4 text-primary" />
            <div className="text-lg font-semibold sm:text-xl">{s.value}</div>
            <div className="text-[11px] leading-tight text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-xl border bg-background">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <span className="text-sm font-medium">Today&apos;s follow-ups</span>
          <span className="text-xs text-primary">View all</span>
        </div>
        <ul className="divide-y">
          {followUps.map((f) => (
            <li key={f.name} className="flex items-center gap-3 px-4 py-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {f.name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{f.name}</div>
                <div className="truncate text-xs text-muted-foreground">{f.note}</div>
              </div>
              <Badge variant="outline" className="hidden sm:inline-flex">
                {f.tag}
              </Badge>
              <span className="text-xs tabular-nums text-muted-foreground">{f.time}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

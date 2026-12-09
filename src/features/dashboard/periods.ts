import { addDays, addMonths, formatDay, startOfMonth } from "@/lib/dates";

export const dashboardPeriods = [
  { value: "month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "90d", label: "Last 90 days" },
  { value: "year", label: "This year" },
] as const;

export type DashboardPeriod = (typeof dashboardPeriods)[number]["value"];
export type DashboardScope = "team" | "mine";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** ?period=&scope= → safe values (This month, Team by default). */
export function parseDashboardParams(sp: SearchParams): { period: DashboardPeriod; scope: DashboardScope } {
  const p = first(sp.period);
  const period = (dashboardPeriods.find((x) => x.value === p)?.value ?? "month") as DashboardPeriod;
  return { period, scope: first(sp.scope) === "mine" ? "mine" : "team" };
}

/** First and last day (inclusive) of a period, in the user's calendar. */
export function periodRange(period: DashboardPeriod, today: string): { from: string; to: string } {
  const monthStart = startOfMonth(today);
  switch (period) {
    case "last-month":
      return { from: addMonths(monthStart, -1), to: addDays(monthStart, -1) };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    default:
      return { from: monthStart, to: today };
  }
}

/** "1 Dec – 17 Dec 2026" style caption for the period. */
export function periodCaption(range: { from: string; to: string }) {
  return `${formatDay(range.from, { short: true })} – ${formatDay(range.to, { short: true })}`;
}

/** Dashboard URL keeping the other choice. Defaults are left out. */
export function dashboardHref({ period, scope }: { period: DashboardPeriod; scope: DashboardScope }) {
  const params = new URLSearchParams();
  if (period !== "month") params.set("period", period);
  if (scope !== "team") params.set("scope", scope);
  const q = params.toString();
  return `/dashboard${q ? `?${q}` : ""}`;
}

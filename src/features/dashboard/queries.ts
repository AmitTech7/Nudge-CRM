import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export type PipelineStage = { id: string; name: string; color: string; deals: number; value: number };
export type OverdueDeal = { id: string; title: string; contact: string | null; balance: number; dueOn: string };

export type DashboardSummary = {
  leads: { total: number; fromForm: number };
  followUps: { due: number; overdue: number };
  bookings: { total: number; done: number };
  won: { deals: number; value: number };
  pipeline: PipelineStage[];
  money: {
    received: number;
    payments: number;
    outstanding: number;
    outstandingDeals: number;
    overdue: number;
    overdueDeals: number;
    overdueList: OverdueDeal[];
  };
};

// ── Reading the JSON safely ──────────────────────────────────
type Obj = { [key: string]: Json | undefined };
const obj = (v: Json | undefined): Obj => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const arr = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
const num = (v: Json | undefined) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : 0;
};
const str = (v: Json | undefined) => (typeof v === "string" ? v : "");

function toSummary(data: Json): DashboardSummary {
  const d = obj(data);
  const leads = obj(d.leads);
  const followUps = obj(d.follow_ups);
  const bookings = obj(d.bookings);
  const won = obj(d.won);
  const money = obj(d.money);
  return {
    leads: { total: num(leads.total), fromForm: num(leads.from_form) },
    followUps: { due: num(followUps.due), overdue: num(followUps.overdue) },
    bookings: { total: num(bookings.total), done: num(bookings.done) },
    won: { deals: num(won.deals), value: num(won.value) },
    pipeline: arr(d.pipeline).map((s) => {
      const o = obj(s);
      return { id: str(o.id), name: str(o.name), color: str(o.color), deals: num(o.deals), value: num(o.value) };
    }),
    money: {
      received: num(money.received),
      payments: num(money.payments),
      outstanding: num(money.outstanding),
      outstandingDeals: num(money.outstanding_deals),
      overdue: num(money.overdue),
      overdueDeals: num(money.overdue_deals),
      overdueList: arr(money.overdue_list).map((r) => {
        const o = obj(r);
        return { id: str(o.id), title: str(o.title), contact: str(o.contact) || null, balance: num(o.balance), dueOn: str(o.due_on) };
      }),
    },
  };
}

/** Every dashboard number in one database call (RLS applies). */
export async function getDashboardSummary(args: {
  organizationId: string;
  from: string;
  to: string;
  today: string;
  timeZone: string | undefined;
  onlyMine: boolean;
}): Promise<DashboardSummary> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_summary", {
    p_organization_id: args.organizationId,
    p_from: args.from,
    p_to: args.to,
    p_today: args.today,
    p_time_zone: args.timeZone ?? "UTC",
    p_only_mine: args.onlyMine,
  });
  if (error) throw new Error(`Could not load the dashboard: ${error.message}`);
  return toSummary(data);
}

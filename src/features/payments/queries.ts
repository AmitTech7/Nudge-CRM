import { createClient } from "@/lib/supabase/server";
import { pageRange, toPageResult } from "@/lib/list-params";
import { toPaymentMethod } from "./schemas";

/** A deal's payments, latest first. */
export async function listPaymentsForDeal(dealId: string, page: number) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("payments")
    .select("id, amount, paid_on, method, reference, note, created_by, created_at", { count: "exact" })
    .eq("deal_id", dealId)
    .order("paid_on", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  return toPageResult((data ?? []).map((p) => ({ ...p, method: toPaymentMethod(p.method) })), count, page);
}

export type PaymentRow = Awaited<ReturnType<typeof listPaymentsForDeal>>["rows"][number];

/** Everything received on a deal. */
export async function totalPaidOnDeal(dealId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("payments").select("amount").eq("deal_id", dealId);
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  return Math.round((data ?? []).reduce((s, p) => s + Number(p.amount), 0) * 100) / 100;
}

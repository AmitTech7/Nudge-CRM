import { createClient } from "@/lib/supabase/server";
import { pageRange, sanitizeSearch, toPageResult, type PageResult } from "@/lib/list-params";
import { toQuoteStatus, type QuoteTab } from "./schemas";

const ITEM_COLUMNS = "id, position, description, quantity, unit_price, discount_percent, amount";
const QUOTE_COLUMNS = `id, number, title, status, valid_until, tax_percent, notes, subtotal, discount_total, tax_amount, total, deal_id, created_at, items:quote_items(${ITEM_COLUMNS})`;
const LIST_COLUMNS = `${QUOTE_COLUMNS}, deal:deals(id, title, contact:contacts(id, full_name))`;

type RawItem = { position: number };
const normalize = <T extends { status: string; items: RawItem[] }>(q: T) => ({
  ...q,
  status: toQuoteStatus(q.status),
  items: [...q.items].sort((a, b) => a.position - b.position),
});

/** A deal's quotes, newest first. */
export async function listQuotesForDeal(dealId: string, page: number) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("quotes")
    .select(QUOTE_COLUMNS, { count: "exact" })
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load quotes: ${error.message}`);
  return toPageResult((data ?? []).map(normalize), count, page);
}

export type QuoteRow = Awaited<ReturnType<typeof listQuotesForDeal>>["rows"][number];

/**
 * One page of the workspace's quotes (newest first), filtered by status tab and search
 * (title, or a number like "12" / "Q-0012"). Accepted quotes come with what's been paid on their deal.
 */
export async function listQuotes(organizationId: string, { tab, q }: { tab: QuoteTab; q: string }, page: number) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);
  let query = supabase.from("quotes").select(LIST_COLUMNS, { count: "exact" }).eq("organization_id", organizationId);
  if (tab !== "all") query = query.eq("status", tab);
  const term = sanitizeSearch(q);
  if (term) {
    const n = /^(q-?)?0*(\d{1,9})$/i.exec(term)?.[2];
    query = n ? query.or(`title.ilike.%${term}%,number.eq.${n}`) : query.ilike("title", `%${term}%`);
  }
  const { data, error, count } = await query.order("created_at", { ascending: false }).range(from, to);
  if (error) throw new Error(`Could not load quotes: ${error.message}`);

  const rows = (data ?? []).map(normalize);
  const paid = await sumPaidByDeal(rows.filter((r) => r.status === "accepted").map((r) => r.deal_id));
  return toPageResult(
    rows.map((r) => ({ ...r, paid: r.status === "accepted" ? (paid.get(r.deal_id) ?? 0) : null })),
    count,
    page
  ) as PageResult<QuoteListRow>;
}

export type QuoteListRow = QuoteRow & {
  deal: { id: string; title: string; contact: { id: string; full_name: string } | null } | null;
  /** Paid so far on the deal (accepted quotes only). */
  paid: number | null;
};

/** Total paid per deal. */
export async function sumPaidByDeal(dealIds: string[]): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  if (!dealIds.length) return totals;
  const supabase = await createClient();
  const { data, error } = await supabase.from("payments").select("deal_id, amount").in("deal_id", [...new Set(dealIds)]);
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  for (const p of data ?? []) totals.set(p.deal_id, (totals.get(p.deal_id) ?? 0) + Number(p.amount));
  return totals;
}

/** The deal's accepted quote (number + total), if any. */
export async function getAcceptedQuote(dealId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotes")
    .select("id, number, total")
    .eq("deal_id", dealId)
    .eq("status", "accepted")
    .maybeSingle();
  if (error) throw new Error(`Could not load quotes: ${error.message}`);
  return data;
}

/** Everything the printable quote needs. Null when not found (or another workspace's). */
export async function getQuoteForPrint(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotes")
    .select(
      `${QUOTE_COLUMNS}, deal:deals(id, title, contact:contacts(full_name, email, phone), company:companies(name, address, email, phone))`
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the quote: ${error.message}`);
  return data ? normalize(data) : null;
}

export type PrintQuote = NonNullable<Awaited<ReturnType<typeof getQuoteForPrint>>>;

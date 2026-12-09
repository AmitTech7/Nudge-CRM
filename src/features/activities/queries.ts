import { createClient } from "@/lib/supabase/server";
import { pageRange, toPageResult, type PageResult } from "@/lib/list-params";
import type { Json } from "@/types/database";
import { toActivityType, type ActivityType, type DealFilter } from "./schemas";

const ACTIVITY_COLUMNS = "id, type, body, occurred_at, meta, created_by, contact_id, deal_id, deal:deals(id, title)";

/** Snapshot values stored with system entries (stage names, deal / task titles). */
export type ActivityMeta = {
  dealTitle?: string;
  stage?: string;
  from?: string;
  to?: string;
  kind?: string;
  taskTitle?: string;
  bookingTitle?: string;
  startsAt?: string;
  fromStartsAt?: string;
  quoteNumber?: number;
  quoteTitle?: string;
  /** Quote total or payment amount, in the workspace currency. */
  amount?: number;
  method?: string;
  documentName?: string;
  /** Lead form: the email / phone matched a contact that already existed. */
  returning?: boolean;
};

const str = (o: Record<string, Json | undefined>, key: string) => (typeof o[key] === "string" ? (o[key] as string) : undefined);
const num = (o: Record<string, Json | undefined>, key: string) => {
  const v = o[key];
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
};

function toMeta(meta: Json): ActivityMeta {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  return {
    dealTitle: str(meta, "deal_title"),
    stage: str(meta, "stage"),
    from: str(meta, "from"),
    to: str(meta, "to"),
    kind: str(meta, "kind"),
    taskTitle: str(meta, "task_title"),
    bookingTitle: str(meta, "booking_title"),
    startsAt: str(meta, "starts_at"),
    fromStartsAt: str(meta, "from_starts_at"),
    quoteNumber: num(meta, "quote_number"),
    quoteTitle: str(meta, "quote_title"),
    amount: num(meta, "total") ?? num(meta, "amount"),
    method: str(meta, "method"),
    documentName: str(meta, "document_name"),
    returning: meta.returning === true ? true : undefined,
  };
}

export type Activity = {
  id: string;
  type: ActivityType;
  body: string | null;
  occurred_at: string;
  meta: ActivityMeta;
  created_by: string | null;
  contact_id: string | null;
  deal_id: string | null;
  deal: { id: string; title: string } | null;
};

/**
 * One page of a contact's or deal's timeline, newest first. A contact's includes its deals'
 * entries; `filter` narrows it to one deal or to general entries (no deal).
 */
export async function listActivitiesFor(
  link: { dealId: string } | { contactId: string },
  page: number,
  filter: DealFilter = { kind: "all" }
): Promise<PageResult<Activity>> {
  const supabase = await createClient();
  const [column, value] = "dealId" in link ? (["deal_id", link.dealId] as const) : (["contact_id", link.contactId] as const);
  const { from, to } = pageRange(page);
  let query = supabase.from("activities").select(ACTIVITY_COLUMNS, { count: "exact" }).eq(column, value);
  if ("contactId" in link && filter.kind === "general") query = query.is("deal_id", null);
  if ("contactId" in link && filter.kind === "deal") query = query.eq("deal_id", filter.dealId);
  const { data, error, count } = await query
    .order("occurred_at", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load the timeline: ${error.message}`);
  const rows: Activity[] = (data ?? []).map((a) => ({ ...a, type: toActivityType(a.type), meta: toMeta(a.meta) }));
  return toPageResult(rows, count, page);
}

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
};

const str = (o: Record<string, Json | undefined>, key: string) => (typeof o[key] === "string" ? (o[key] as string) : undefined);

function toMeta(meta: Json): ActivityMeta {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  return {
    dealTitle: str(meta, "deal_title"),
    stage: str(meta, "stage"),
    from: str(meta, "from"),
    to: str(meta, "to"),
    kind: str(meta, "kind"),
    taskTitle: str(meta, "task_title"),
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

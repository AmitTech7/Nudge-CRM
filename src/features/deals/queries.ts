import { createClient } from "@/lib/supabase/server";
import { pageRange, sanitizeSearch, toPageResult, type PageResult } from "@/lib/list-params";
import { toStageColor, toStageKind } from "@/features/pipelines/schemas";
import type { Option } from "@/components/shared/option-select";

const DEAL_COLUMNS =
  "id, title, value, expected_close_date, balance_due_on, closed_at, notes, owner_id, stage_id, contact_id, company_id, custom_data, created_at, updated_at, contact:contacts(id, full_name), company:companies(id, name), stage:stages(id, name, color, kind)";

/** Board/list size cap; the board shows a hint when it's reached. */
export const BOARD_LIMIT = 500;

export type BoardFilters = { q: string; owner: string };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Parse ?q=&owner= safely. `owner` is a member's user id or "" for everyone. */
export function parseBoardFilters(sp: Record<string, string | string[] | undefined>): BoardFilters {
  const owner = first(sp.owner).trim();
  return {
    q: first(sp.q).trim().slice(0, 80),
    owner: /^[0-9a-f-]{36}$/i.test(owner) ? owner : "",
  };
}

type WithStage = { stage: { id: string; name: string; color: string; kind: string } | null };

/** Narrow the stage's colour/kind strings to their unions. */
function normalize<T extends WithStage>(d: T) {
  return {
    ...d,
    stage: d.stage ? { ...d.stage, color: toStageColor(d.stage.color), kind: toStageKind(d.stage.kind) } : null,
  };
}

/** Deals for the kanban board of one pipeline, newest activity first. */
export async function listBoardDeals(organizationId: string, pipelineId: string, { q, owner }: BoardFilters) {
  const supabase = await createClient();
  let query = supabase
    .from("deals")
    .select(DEAL_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("pipeline_id", pipelineId)
    .order("updated_at", { ascending: false })
    .limit(BOARD_LIMIT);
  const s = sanitizeSearch(q);
  if (s) query = query.ilike("title", `%${s}%`);
  if (owner) query = query.eq("owner_id", owner);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load deals: ${error.message}`);
  return (data ?? []).map(normalize);
}

export type Deal = Awaited<ReturnType<typeof listBoardDeals>>[number];

/** Returns null when the deal doesn't exist or belongs to another organization (RLS). */
export async function getDeal(id: string): Promise<Deal | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("deals").select(DEAL_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // malformed uuid in the URL
    throw new Error(`Could not load deal: ${error.message}`);
  }
  return data ? normalize(data) : null;
}

/** One page of the deals linked to a contact or a company (detail pages), newest first. */
export async function listDealsFor(
  link: { contactId: string } | { companyId: string },
  page: number
): Promise<PageResult<Deal>> {
  const supabase = await createClient();
  const [column, value] = "contactId" in link ? ["contact_id", link.contactId] as const : ["company_id", link.companyId] as const;
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("deals")
    .select(DEAL_COLUMNS, { count: "exact" })
    .eq(column, value)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load deals: ${error.message}`);
  return toPageResult((data ?? []).map(normalize), count, page);
}

/** Is there at least one contact? (A deal needs one.) */
export async function hasContacts(organizationId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("contacts")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId);
  if (error) throw new Error(`Could not load contacts: ${error.message}`);
  return (count ?? 0) > 0;
}

/** Open deals for pickers (e.g. the task form), with each deal's contact. */
export async function listOpenDealOptions(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .select("id, title, contact_id, contact:contacts(full_name)")
    .eq("organization_id", organizationId)
    .is("closed_at", null)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`Could not load deals: ${error.message}`);
  return data ?? [];
}

/**
 * A contact's deals for pickers (e.g. "About which deal?" on the timeline): open deals first,
 * then newest. Labels read "3 bhk flat · Qualified".
 */
export async function listContactDealOptions(contactId: string): Promise<Option[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .select("id, title, closed_at, stage:stages(name)")
    .eq("contact_id", contactId)
    .order("closed_at", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load deals: ${error.message}`);
  return (data ?? []).map((d) => ({ value: d.id, label: d.stage?.name ? `${d.title} · ${d.stage.name}` : d.title }));
}

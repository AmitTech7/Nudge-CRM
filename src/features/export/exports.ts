import { createClient } from "@/lib/supabase/server";
import { csvDownload, csvFilename } from "@/lib/csv";
import { parseListParams, sanitizeSearch } from "@/lib/list-params";
import { getOrgContext, listOrgMembers } from "@/features/organizations/queries";
import { parseBoardFilters } from "@/features/deals/queries";
import { sourceLabel } from "@/features/contacts/schemas";
import { listCustomFields } from "@/features/custom-fields/queries";
import { customValueToCsv } from "@/features/custom-fields/schemas";

/** Most rows in one export file. */
export const MAX_EXPORT_ROWS = 10_000;
const CHUNK = 1000;

type SearchParams = Record<string, string | string[] | undefined>;

const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

/** Fetch every page of a query (1,000 at a time) up to MAX_EXPORT_ROWS. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let from = 0; from < MAX_EXPORT_ROWS; from += CHUNK) {
    const { data, error } = await page(from, Math.min(from + CHUNK, MAX_EXPORT_ROWS) - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < CHUNK) break;
  }
  return rows;
}

/** Admins only. Returns the org context, or a ready error response. */
async function adminContext() {
  const ctx = await getOrgContext();
  if (!ctx) return { error: new Response("Please log in again.", { status: 401 }) };
  if (ctx.role !== "admin") return { error: new Response("Only admins can export.", { status: 403 }) };
  return { ctx };
}

async function ownerNames(organizationId: string) {
  const members = await listOrgMembers(organizationId);
  return new Map(members.map((m) => [m.userId, m.email]));
}

/** Contacts (named with the workspace's words), with the list page's search + tag filters. */
export async function exportContacts(sp: SearchParams): Promise<Response> {
  const { ctx, error } = await adminContext();
  if (error) return error;
  const { q, tag } = parseListParams(sp);
  const supabase = await createClient();
  const s = sanitizeSearch(q);
  const [rows, owners, fields] = await Promise.all([
    fetchAll((from, to) => {
      let query = supabase
        .from("contacts")
        .select("first_name, last_name, email, phone, source, tags, owner_id, custom_data, created_at, company:companies(name)")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .range(from, to);
      if (s) query = query.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`);
      if (tag) query = query.contains("tags", [tag]);
      return query;
    }),
    ownerNames(ctx.organizationId),
    listCustomFields(ctx.organizationId, "contact"),
  ]);

  const w = ctx.words;
  return csvDownload(
    [
      ["First name", "Last name", "Email", "Phone", w.company.one, "Source", "Tags", "Owner", "Added on", ...fields.map((f) => f.label)],
      ...rows.map((c) => [
        c.first_name,
        c.last_name,
        c.email,
        c.phone,
        c.company?.name,
        sourceLabel(c.source),
        c.tags.join("; "),
        c.owner_id ? owners.get(c.owner_id) : "",
        day(c.created_at),
        ...fields.map((f) => customValueToCsv(f, c.custom_data)),
      ]),
    ],
    csvFilename(w.contact.many)
  );
}

/** Companies, with the list page's search + tag filters. */
export async function exportCompanies(sp: SearchParams): Promise<Response> {
  const { ctx, error } = await adminContext();
  if (error) return error;
  const { q, tag } = parseListParams(sp);
  const supabase = await createClient();
  const s = sanitizeSearch(q);
  const [rows, owners, fields] = await Promise.all([
    fetchAll((from, to) => {
      let query = supabase
        .from("companies")
        .select("name, website, email, phone, address, tags, owner_id, custom_data, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .range(from, to);
      if (s) query = query.or(`name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%,website.ilike.%${s}%`);
      if (tag) query = query.contains("tags", [tag]);
      return query;
    }),
    ownerNames(ctx.organizationId),
    listCustomFields(ctx.organizationId, "company"),
  ]);

  const w = ctx.words;
  return csvDownload(
    [
      [`${w.company.one} name`, "Website", "Email", "Phone", "Address", "Tags", "Owner", "Added on", ...fields.map((f) => f.label)],
      ...rows.map((c) => [
        c.name,
        c.website,
        c.email,
        c.phone,
        c.address,
        c.tags.join("; "),
        c.owner_id ? owners.get(c.owner_id) : "",
        day(c.created_at),
        ...fields.map((f) => customValueToCsv(f, c.custom_data)),
      ]),
    ],
    csvFilename(w.company.many)
  );
}

/** Deals (every pipeline), with the board's search + owner filters. */
export async function exportDeals(sp: SearchParams): Promise<Response> {
  const { ctx, error } = await adminContext();
  if (error) return error;
  const { q, owner } = parseBoardFilters(sp);
  const supabase = await createClient();
  const s = sanitizeSearch(q);
  const [rows, owners, org, fields] = await Promise.all([
    fetchAll((from, to) => {
      let query = supabase
        .from("deals")
        .select(
          "title, value, expected_close_date, closed_at, owner_id, custom_data, created_at, contact:contacts(full_name, email), company:companies(name), stage:stages(name, kind)"
        )
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .range(from, to);
      if (s) query = query.ilike("title", `%${s}%`);
      if (owner) query = query.eq("owner_id", owner);
      return query;
    }),
    ownerNames(ctx.organizationId),
    supabase.from("organizations").select("currency").eq("id", ctx.organizationId).maybeSingle(),
    listCustomFields(ctx.organizationId, "deal"),
  ]);
  const currency = org.data?.currency ?? "";

  const status = (kind: string | undefined) => (kind === "won" ? "Won" : kind === "lost" ? "Lost" : "Open");
  const w = ctx.words;
  return csvDownload(
    [
      [
        w.deal.one,
        w.contact.one,
        `${w.contact.one} email`,
        w.company.one,
        "Stage",
        "Status",
        "Value",
        "Currency",
        "Expected close",
        "Owner",
        "Created",
        "Closed",
        ...fields.map((f) => f.label),
      ],
      ...rows.map((d) => [
        d.title,
        d.contact?.full_name,
        d.contact?.email,
        d.company?.name,
        d.stage?.name,
        status(d.stage?.kind),
        d.value == null ? null : Number(d.value),
        currency,
        d.expected_close_date ?? "",
        d.owner_id ? owners.get(d.owner_id) : "",
        day(d.created_at),
        day(d.closed_at),
        ...fields.map((f) => customValueToCsv(f, d.custom_data)),
      ]),
    ],
    csvFilename(w.deal.many)
  );
}

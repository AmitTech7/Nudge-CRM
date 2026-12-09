import { createClient } from "@/lib/supabase/server";
import { pageRange, sanitizeSearch, toPageResult, type ListParams, type PageResult } from "@/lib/list-params";

const CONTACT_COLUMNS =
  "id, first_name, last_name, full_name, email, phone, source, tags, owner_id, company_id, custom_data, created_at, company:companies(id, name)";

export async function listContacts(organizationId: string, { q, tag, page }: ListParams) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);

  let query = supabase
    .from("contacts")
    .select(CONTACT_COLUMNS, { count: "exact" })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .range(from, to);

  const s = sanitizeSearch(q);
  if (s) query = query.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`);
  if (tag) query = query.contains("tags", [tag]);

  const { data, error, count } = await query;
  if (error) throw new Error(`Could not load contacts: ${error.message}`);
  return toPageResult(data, count, page);
}

export type ContactRow = Awaited<ReturnType<typeof listContacts>>["rows"][number];

/** Returns null when the contact doesn't exist or belongs to another organization (RLS). */
export async function getContact(id: string): Promise<ContactRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("contacts").select(CONTACT_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // malformed uuid in the URL
    throw new Error(`Could not load contact: ${error.message}`);
  }
  return data;
}

/** One page of the contacts linked to a company. */
export async function listContactsForCompany(companyId: string, page: number): Promise<PageResult<ContactRow>> {
  const supabase = await createClient();
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("contacts")
    .select(CONTACT_COLUMNS, { count: "exact" })
    .eq("company_id", companyId)
    .order("full_name")
    .range(from, to);
  if (error) throw new Error(`Could not load contacts: ${error.message}`);
  return toPageResult(data, count, page);
}

/** Lightweight list for pickers (e.g. the deal form's contact select), with each contact's company. */
export async function listContactOptions(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .select("id, full_name, company_id")
    .eq("organization_id", organizationId)
    .order("full_name")
    .limit(1000);
  if (error) throw new Error(`Could not load contacts: ${error.message}`);
  return data ?? [];
}

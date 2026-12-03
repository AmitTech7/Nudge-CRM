import { createClient } from "@/lib/supabase/server";
import { pageRange, sanitizeSearch, toPageResult, type ListParams } from "@/lib/list-params";
import type { Tables } from "@/types/database";

export type Company = Tables<"companies">;

export async function listCompanies(organizationId: string, { q, tag, page }: ListParams) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);

  let query = supabase
    .from("companies")
    .select("*", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .range(from, to);

  const s = sanitizeSearch(q);
  if (s) query = query.or(`name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%,website.ilike.%${s}%`);
  if (tag) query = query.contains("tags", [tag]);

  const { data, error, count } = await query;
  if (error) throw new Error(`Could not load companies: ${error.message}`);
  return toPageResult(data, count, page);
}

/** Returns null when the company doesn't exist or belongs to another organization (RLS). */
export async function getCompany(id: string): Promise<Company | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // malformed uuid in the URL
    throw new Error(`Could not load company: ${error.message}`);
  }
  return data;
}

/** Lightweight list for pickers (e.g. the contact form's company select). */
export async function listCompanyOptions(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .select("id, name")
    .eq("organization_id", organizationId)
    .order("name")
    .limit(500);
  if (error) throw new Error(`Could not load companies: ${error.message}`);
  return (data ?? []).map((c) => ({ value: c.id, label: c.name }));
}

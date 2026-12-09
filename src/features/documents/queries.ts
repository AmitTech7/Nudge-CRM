import { createClient } from "@/lib/supabase/server";
import { pageRange, toPageResult } from "@/lib/list-params";
import type { DocumentLink } from "./schemas";

const DOCUMENT_COLUMNS = "id, name, size_bytes, mime_type, created_by, created_at, contact_id, company_id, deal_id, deal:deals(id, title)";

const linkColumn = (link: DocumentLink) =>
  "dealId" in link ? (["deal_id", link.dealId] as const) : "companyId" in link ? (["company_id", link.companyId] as const) : (["contact_id", link.contactId] as const);

/** One page of a record's documents, newest first. A contact's include those on their deals. */
export async function listDocumentsFor(link: DocumentLink, page: number) {
  const supabase = await createClient();
  const [column, value] = linkColumn(link);
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("documents")
    .select(DOCUMENT_COLUMNS, { count: "exact" })
    .eq(column, value)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load documents: ${error.message}`);
  return toPageResult(data ?? [], count, page);
}

export type DocumentRow = Awaited<ReturnType<typeof listDocumentsFor>>["rows"][number];

/** A document's file location, if the signed-in user can see it. */
export async function getDocumentFile(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").select("id, name, storage_path, mime_type").eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new Error(`Could not load the document: ${error.message}`);
  }
  return data;
}

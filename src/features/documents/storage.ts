// Server-only helpers (imported by Server Actions).
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export const DOCUMENTS_BUCKET = "documents";

/** Remove files from the documents bucket. Best effort: a leftover file is invisible, never a broken record. */
export async function removeStoredFiles(supabase: SupabaseClient<Database>, paths: string[]) {
  if (!paths.length) return;
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).remove(paths.slice(i, i + 100));
    if (error) console.error("Could not remove document files", error.message);
  }
}

/**
 * The file paths of a contact's or company's documents — read BEFORE deleting the record
 * (its documents go with it), then passed to `removeStoredFiles` once the delete succeeded.
 */
export async function documentPathsFor(link: { contactId: string } | { companyId: string }): Promise<string[]> {
  const supabase = await createClient();
  const [column, value] = "contactId" in link ? (["contact_id", link.contactId] as const) : (["company_id", link.companyId] as const);
  const { data, error } = await supabase.from("documents").select("storage_path").eq(column, value);
  if (error) throw new Error(`Could not load documents: ${error.message}`);
  return (data ?? []).map((d) => d.storage_path);
}

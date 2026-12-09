import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { pageRange, toPageResult } from "@/lib/list-params";
import { toTemplateChannel } from "./schemas";

const COLUMNS = "id, name, channel, subject, body, updated_at";

type Raw = { channel: string };
const normalize = <T extends Raw>(t: T) => ({ ...t, channel: toTemplateChannel(t.channel) });

/** One page of the workspace's templates (Settings), A–Z. */
export async function listTemplates(organizationId: string, page: number) {
  const supabase = await createClient();
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("message_templates")
    .select(COLUMNS, { count: "exact" })
    .eq("organization_id", organizationId)
    .order("name")
    .range(from, to);
  if (error) throw new Error(`Could not load message templates: ${error.message}`);
  return toPageResult((data ?? []).map(normalize), count, page);
}

export type TemplateRow = Awaited<ReturnType<typeof listTemplates>>["rows"][number];

/** Every template, for the "Message" panel (a workspace has a handful; capped at 200). */
export const listAllTemplates = cache(async (organizationId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_templates")
    .select(COLUMNS)
    .eq("organization_id", organizationId)
    .order("name")
    .limit(200);
  if (error) throw new Error(`Could not load message templates: ${error.message}`);
  return (data ?? []).map(normalize);
});

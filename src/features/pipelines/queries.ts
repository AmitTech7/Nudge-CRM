import { createClient } from "@/lib/supabase/server";
import { toStageColor, toStageKind, type Stage } from "./schemas";

export type Pipeline = { id: string; name: string; stages: Stage[] };

/**
 * The organization's default pipeline with its stages in board order.
 * Every organization gets one automatically; null only if it was removed.
 */
export async function getDefaultPipeline(organizationId: string): Promise<Pipeline | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pipelines")
    .select("id, name, stages(id, name, color, position, kind, follow_up_days)")
    .eq("organization_id", organizationId)
    .eq("is_default", true)
    .order("position", { referencedTable: "stages", ascending: true })
    .maybeSingle();

  if (error) throw new Error(`Could not load your pipeline: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    stages: data.stages.map((s) => ({
      id: s.id,
      name: s.name,
      color: toStageColor(s.color),
      position: s.position,
      kind: toStageKind(s.kind),
      followUpDays: s.follow_up_days,
    })),
  };
}

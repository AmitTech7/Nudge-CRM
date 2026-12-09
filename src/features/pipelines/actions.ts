"use server";

import { can } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext, type OrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import { getDefaultPipeline, type Pipeline } from "./queries";
import { stageKindLabel, stageSchema, toFollowUpDays, type StageInput, type StageKind } from "./schemas";

const toRow = (input: StageInput) => ({ name: input.name, color: input.color, kind: input.kind, follow_up_days: toFollowUpDays(input) });

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const ADMIN_ONLY = "Only admins can change the pipeline.";

type AdminPipeline = { ok: true; ctx: OrgContext; pipeline: Pipeline } | { ok: false; result: ActionResult };

/** Verified admin + their organization's default pipeline. */
async function requireAdminPipeline(): Promise<AdminPipeline> {
  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, result: { ok: false, message: SIGNED_OUT } };
  if (!can(ctx.role, "update", "pipeline")) return { ok: false, result: { ok: false, message: ADMIN_ONLY } };
  const pipeline = await getDefaultPipeline(ctx.organizationId);
  if (!pipeline) return { ok: false, result: { ok: false, message: "Your workspace has no pipeline. Refresh and try again." } };
  return { ok: true, ctx, pipeline };
}

/** The board needs at least one stage of every kind; refuse changes that would remove the last one. */
function removesLastOfKind(pipeline: Pipeline, stageId: string, nextKind: StageKind | null) {
  const stage = pipeline.stages.find((s) => s.id === stageId);
  if (!stage || stage.kind === nextKind) return null;
  const sameKind = pipeline.stages.filter((s) => s.kind === stage.kind).length;
  return sameKind <= 1 ? stage.kind : null;
}

const lastKindMessage = (kind: StageKind) =>
  `You need at least one "${stageKindLabel(kind)}" stage, so this one has to stay.`;

// Stages show up on the board, settings, and every deal badge.
const revalidatePipeline = () => revalidatePath("/", "layout");

export async function createStage(input: unknown): Promise<ActionResult> {
  const parsed = stageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const auth = await requireAdminPipeline();
  if (!auth.ok) return auth.result;
  const { ctx, pipeline } = auth;

  if (pipeline.stages.length >= 20) return { ok: false, message: "A pipeline can have up to 20 stages." };
  if (pipeline.stages.some((s) => s.name.toLowerCase() === parsed.data.name.toLowerCase())) {
    return { ok: false, message: INVALID, fieldErrors: { name: ["A stage with this name already exists"] } };
  }

  // New stages go before the first won/lost stage, so closed stages stay at the end.
  const firstClosed = pipeline.stages.find((s) => s.kind !== "open");
  const position = Math.max(-1, ...pipeline.stages.map((s) => s.position)) + 1;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stages")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId, pipeline_id: pipeline.id, position })
    .select("id")
    .single();
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't add the stage. Try again.") };

  if (parsed.data.kind === "open" && firstClosed) {
    const ids = pipeline.stages.map((s) => s.id);
    ids.splice(ids.indexOf(firstClosed.id), 0, data.id);
    await supabase.rpc("reorder_stages", { p_pipeline_id: pipeline.id, p_stage_ids: ids });
  }

  revalidatePipeline();
  return { ok: true, message: "Stage added" };
}

export async function updateStage(id: unknown, input: unknown): Promise<ActionResult> {
  const stageId = idSchema.safeParse(id);
  const parsed = stageSchema.safeParse(input);
  if (!stageId.success) return { ok: false, message: "Stage not found." };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const auth = await requireAdminPipeline();
  if (!auth.ok) return auth.result;
  const { ctx, pipeline } = auth;

  if (!pipeline.stages.some((s) => s.id === stageId.data)) return { ok: false, message: "Stage not found." };
  if (pipeline.stages.some((s) => s.id !== stageId.data && s.name.toLowerCase() === parsed.data.name.toLowerCase())) {
    return { ok: false, message: INVALID, fieldErrors: { name: ["A stage with this name already exists"] } };
  }
  const lastKind = removesLastOfKind(pipeline, stageId.data, parsed.data.kind);
  if (lastKind) return { ok: false, message: lastKindMessage(lastKind), fieldErrors: { kind: [lastKindMessage(lastKind)] } };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stages")
    .update(toRow(parsed.data))
    .eq("id", stageId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't save the stage. Try again.") };
  if (!data.length) return { ok: false, message: "Stage not found." };

  // Changing what a stage means updates the close date of the deals already in it.
  const before = pipeline.stages.find((s) => s.id === stageId.data);
  if (before && before.kind !== parsed.data.kind) {
    const deals = supabase.from("deals");
    await (parsed.data.kind === "open"
      ? deals.update({ closed_at: null }).eq("stage_id", stageId.data)
      : deals.update({ closed_at: new Date().toISOString() }).eq("stage_id", stageId.data).is("closed_at", null));
  }

  revalidatePipeline();
  return { ok: true, message: "Stage saved" };
}

export async function deleteStage(id: unknown): Promise<ActionResult> {
  const stageId = idSchema.safeParse(id);
  if (!stageId.success) return { ok: false, message: "Stage not found." };

  const auth = await requireAdminPipeline();
  if (!auth.ok) return auth.result;
  const { ctx, pipeline } = auth;

  if (!pipeline.stages.some((s) => s.id === stageId.data)) return { ok: false, message: "Stage not found." };
  const lastKind = removesLastOfKind(pipeline, stageId.data, null);
  if (lastKind) return { ok: false, message: lastKindMessage(lastKind) };

  const supabase = await createClient();
  const { count, error: countError } = await supabase
    .from("deals")
    .select("id", { count: "exact", head: true })
    .eq("stage_id", stageId.data);
  const w = ctx.words;
  if (countError) return { ok: false, message: `Couldn't check this stage's ${w.deal.manyLower}. Try again.` };
  if (count) {
    return {
      ok: false,
      message: `This stage still has ${count} ${count === 1 ? w.deal.oneLower : w.deal.manyLower}. Move ${count === 1 ? "it" : "them"} to another stage first.`,
    };
  }

  const { data, error } = await supabase
    .from("stages")
    .delete()
    .eq("id", stageId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) {
    if (error.code === "23503") return { ok: false, message: `This stage still has ${w.deal.manyLower}. Move them to another stage first.` };
    return { ok: false, message: friendlyDbError(error, "Couldn't delete the stage. Try again.") };
  }
  if (!data.length) return { ok: false, message: "Stage not found." };

  revalidatePipeline();
  return { ok: true, message: "Stage deleted" };
}

export async function reorderStages(stageIds: unknown): Promise<ActionResult> {
  const ids = z.array(idSchema).min(1).max(20).safeParse(stageIds);
  if (!ids.success) return { ok: false, message: "That order isn't valid. Refresh and try again." };

  const auth = await requireAdminPipeline();
  if (!auth.ok) return auth.result;

  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_stages", { p_pipeline_id: auth.pipeline.id, p_stage_ids: ids.data });
  if (error) {
    if (error.code === "22023") return { ok: false, message: "The stages changed meanwhile. Refresh and try again." };
    return { ok: false, message: friendlyDbError(error, "Couldn't save the new order. Try again.") };
  }

  revalidatePipeline();
  return { ok: true, message: "Order saved" };
}

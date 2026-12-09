"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays } from "@/lib/dates";
import { can, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { getUserToday } from "@/lib/user-today";
import { emptyToNull, friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import type { Words } from "@/lib/labels";
import { taskSchema, type TaskInput } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Task not found.";

const toRow = (t: TaskInput) => ({
  title: t.title.trim(),
  type: t.type,
  priority: t.priority,
  due_date: t.dueDate,
  due_time: t.dueTime || null,
  assignee_id: t.assigneeId,
  deal_id: t.dealId,
  contact_id: t.contactId,
  notes: emptyToNull(t.notes),
});

// Tasks show up in the sidebar badge, dashboard, /tasks, deal/contact pages and board cards.
const revalidateTasks = () => revalidatePath("/", "layout");

function taskDbError(error: { code?: string; message?: string }, fallback: string, w: Words): ActionResult<never> {
  if (error.code === "23503") {
    const msg = error.message ?? "";
    if (msg.includes("deal")) return { ok: false, message: INVALID, fieldErrors: { dealId: [`That ${w.deal.oneLower} no longer exists`] } };
    return { ok: false, message: INVALID, fieldErrors: { contactId: [`That ${w.contact.oneLower} no longer exists`] } };
  }
  if (error.code === "42501") return { ok: false, message: INVALID, fieldErrors: { assigneeId: ["Choose someone from your team"] } };
  return { ok: false, message: friendlyDbError(error, fallback) };
}

export async function createTask(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "create", "tasks")) return { ok: false, message: notAllowed("create", "tasks") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({ ...toRow(parsed.data), organization_id: ctx.organizationId })
    .select("id")
    .single();
  if (error) return taskDbError(error, "Couldn't save the task. Try again.", ctx.words);

  revalidateTasks();
  return { ok: true, message: "Task added", data: { id: data.id } };
}

export async function updateTask(id: unknown, input: unknown): Promise<ActionResult> {
  const taskId = idSchema.safeParse(id);
  const parsed = taskSchema.safeParse(input);
  if (!taskId.success) return { ok: false, message: NOT_FOUND };
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "tasks")) return { ok: false, message: notAllowed("update", "tasks") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update(toRow(parsed.data))
    .eq("id", taskId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return taskDbError(error, "Couldn't save the task. Try again.", ctx.words);
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTasks();
  return { ok: true, message: "Task updated" };
}

/** Mark a task done (or not done again — used by "Undo"). */
export async function completeTask(id: unknown, done: unknown): Promise<ActionResult> {
  const taskId = idSchema.safeParse(id);
  const isDone = z.boolean().safeParse(done);
  if (!taskId.success || !isDone.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "tasks")) return { ok: false, message: notAllowed("update", "tasks") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update(isDone.data ? { completed_at: new Date().toISOString(), completed_by: ctx.userId } : { completed_at: null, completed_by: null })
    .eq("id", taskId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) {
    // Re-opening an automatic follow-up while the deal already has a newer one.
    if (error.code === "23505") return { ok: false, message: `This ${ctx.words.deal.oneLower} already has an open follow-up.` };
    return { ok: false, message: friendlyDbError(error, "Couldn't update the task. Try again.") };
  }
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTasks();
  return { ok: true, message: isDone.data ? "Task completed" : "Task reopened" };
}

/** Push the due date to N days from today (in the user's time zone). */
export async function snoozeTask(id: unknown, days: unknown): Promise<ActionResult> {
  const taskId = idSchema.safeParse(id);
  const n = z.number().int().min(1).max(30).safeParse(days);
  if (!taskId.success) return { ok: false, message: NOT_FOUND };
  if (!n.success) return { ok: false, message: "Pick how long to snooze for." };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "tasks")) return { ok: false, message: notAllowed("update", "tasks") };

  const dueDate = addDays(await getUserToday(), n.data);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ due_date: dueDate })
    .eq("id", taskId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't snooze the task. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTasks();
  return { ok: true, message: n.data === 1 ? "Snoozed until tomorrow" : `Snoozed for ${n.data} days` };
}

export async function deleteTask(id: unknown): Promise<ActionResult> {
  const taskId = idSchema.safeParse(id);
  if (!taskId.success) return { ok: false, message: NOT_FOUND };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "delete", "tasks")) return { ok: false, message: notAllowed("delete", "tasks") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId.data)
    .eq("organization_id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the task. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateTasks();
  return { ok: true, message: "Task deleted" };
}

"use server";

import type { Words } from "@/lib/labels";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, listOrgMembers } from "@/features/organizations/queries";
import type { Json } from "@/types/database";
import type { ActionResult } from "@/types";
import { listCustomFields } from "@/features/custom-fields/queries";
import { checkRecord, IMPORT_BATCH, type ImportKind, type RowResult } from "./fields";

const batchSchema = z
  .array(z.record(z.string().max(60), z.string().max(5000)))
  .min(1)
  .max(IMPORT_BATCH);

/**
 * Admins: import one batch (up to 500 rows) of already-matched records.
 * Every row is checked again here; the database adds them one by one and skips existing ones.
 * Returns one result per row, in the same order.
 */
export async function importBatch(kind: unknown, records: unknown): Promise<ActionResult<{ results: RowResult[] }>> {
  const k = z.enum(["contacts", "companies"]).safeParse(kind);
  const batch = batchSchema.safeParse(records);
  if (!k.success || !batch.success) return { ok: false, message: "This file couldn't be read. Try again." };
  const importKind: ImportKind = k.data;

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: "Your session expired. Please log in again." };
  if (ctx.role !== "admin" || !can(ctx.role, "create", importKind)) return { ok: false, message: "Only admins can import." };

  const [members, customFields] = await Promise.all([
    listOrgMembers(ctx.organizationId),
    listCustomFields(ctx.organizationId, importKind === "contacts" ? "contact" : "company"),
  ]);
  const memberByEmail = new Map(members.map((m) => [m.email.toLowerCase(), m.userId]));

  const results: RowResult[] = new Array(batch.data.length);
  const toSend: { index: number; row: Record<string, Json>; warning?: string }[] = [];

  batch.data.forEach((record, index) => {
    const checked = checkRecord(importKind, record, customFields);
    if (!checked.ok) {
      results[index] = { status: "error", message: checked.message };
      return;
    }
    const owner = checked.value.owner.trim().toLowerCase();
    const ownerId = owner ? (memberByEmail.get(owner) ?? null) : null;
    const warning = owner && !ownerId ? `Owner ${owner} is not on your team, added without an owner` : undefined;

    if (checked.kind === "contacts") {
      const v = checked.value;
      toSend.push({
        index,
        warning,
        row: { first_name: v.firstName, last_name: v.lastName, email: v.email, phone: v.phone, company: v.company, source: v.source, tags: v.tags, owner_id: ownerId, custom: checked.custom },
      });
    } else {
      const v = checked.value;
      toSend.push({
        index,
        warning,
        row: { name: v.name, website: v.website, email: v.email, phone: v.phone, address: v.address, tags: v.tags, owner_id: ownerId, custom: checked.custom },
      });
    }
  });

  if (toSend.length) {
    const supabase = await createClient();
    const rows = toSend.map((s) => s.row);
    const { data, error } =
      importKind === "contacts"
        ? await supabase.rpc("import_contacts", { p_organization_id: ctx.organizationId, p_rows: rows })
        : await supabase.rpc("import_companies", { p_organization_id: ctx.organizationId, p_rows: rows });
    if (error) {
      console.error("import failed", error.code, error.message);
      return { ok: false, message: error.code === "42501" ? "Only admins can import." : "The import stopped. Try again." };
    }
    const fromDb = Array.isArray(data) ? data.map(toRowResult) : [];
    toSend.forEach((sent, i) => {
      const r = withWords(fromDb[i] ?? { status: "error", message: "No result for this row" }, ctx.words);
      const warning = [r.warning, r.status === "added" ? sent.warning : undefined].filter(Boolean).join(". ") || undefined;
      results[sent.index] = { ...r, warning };
    });
    revalidatePath(`/${importKind}`);
  }

  return { ok: true, message: "Batch imported", data: { results } };
}

/** The database writes 'Company "X" not found, …' — show it with the workspace's word for companies. */
function withWords(r: RowResult, w: Words): RowResult {
  const match = r.warning?.match(/^Company "(.*)" not found, added without a company$/);
  if (!match) return r;
  return { ...r, warning: `${w.company.one} "${match[1]}" not found, added without ${w.company.aOne}` };
}

/** One database result → RowResult (anything unexpected counts as an error). */
function toRowResult(value: Json): RowResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { status: "error", message: "No result for this row" };
  const text = (key: string) => (typeof value[key] === "string" ? (value[key] as string) : undefined);
  const status = text("status");
  if (status !== "added" && status !== "duplicate" && status !== "error") return { status: "error", message: "No result for this row" };
  return { status, message: text("message"), warning: text("warning") };
}

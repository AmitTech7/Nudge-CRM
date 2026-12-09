"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, canChangeOwn, notAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, idSchema } from "@/lib/validation";
import { getOrgContext } from "@/features/organizations/queries";
import type { ActionResult } from "@/types";
import type { Words } from "@/lib/labels";
import { recordDocumentsSchema, renameDocumentSchema } from "./schemas";
import { removeStoredFiles } from "./storage";

const SIGNED_OUT = "Your session expired. Please log in again.";
const NOT_FOUND = "Document not found.";

// Documents show on contact / company / deal pages and their timelines.
const revalidateDocuments = () => revalidatePath("/", "layout");

function saveError(error: { code?: string; message?: string }, w: Words): string {
  const msg = error.message ?? "";
  if (error.code === "23503" && msg.includes("not uploaded")) return "The upload didn't finish. Try again.";
  if (error.code === "23503") return "The record it belongs to no longer exists.";
  if (error.code === "23514" && msg.includes("another contact")) return `That ${w.deal.oneLower} belongs to another ${w.contact.oneLower}.`;
  return friendlyDbError(error, "Couldn't save the file. Try again.");
}

/**
 * Save files the browser has just uploaded to Storage. Each file is saved on its own, so one bad
 * file doesn't stop the rest; a file that can't be saved is removed from Storage again.
 */
export async function recordDocuments(input: unknown): Promise<ActionResult<{ failed: { id: string; message: string }[] }>> {
  const parsed = recordDocumentsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Something went wrong with the upload. Try again." };

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "create", "documents")) return { ok: false, message: notAllowed("create", "documents") };

  const { link, dealId, files } = parsed.data;
  const links = {
    contact_id: "contactId" in link ? link.contactId : null,
    company_id: "companyId" in link ? link.companyId : null,
    deal_id: "dealId" in link ? link.dealId : dealId || null,
  };

  const supabase = await createClient();
  const failed: { id: string; message: string }[] = [];
  for (const file of files) {
    // The file must sit in this workspace's folder, under its own id (the database checks this too).
    if (!file.storagePath.startsWith(`${ctx.organizationId}/${file.id}/`)) {
      failed.push({ id: file.id, message: "Something went wrong with the upload. Try again." });
      continue;
    }
    const { error } = await supabase.from("documents").insert({
      id: file.id,
      organization_id: ctx.organizationId,
      name: file.name,
      storage_path: file.storagePath,
      created_by: ctx.userId,
      ...links,
    });
    if (error) {
      failed.push({ id: file.id, message: saveError(error, ctx.words) });
      // Tidy up our own upload — but never a file that is someone else's (42501) or already
      // belongs to a saved document (23505).
      if (error.code !== "42501" && error.code !== "23505") await removeStoredFiles(supabase, [file.storagePath]);
    }
  }

  const saved = files.length - failed.length;
  if (saved) revalidateDocuments();
  const files_ = (n: number) => `${n} file${n === 1 ? "" : "s"}`;
  if (!failed.length) return { ok: true, message: `${files_(saved)} uploaded`, data: { failed } };
  if (!saved) return { ok: false, message: failed[0].message, data: { failed } };
  return { ok: true, message: `${files_(saved)} uploaded, ${files_(failed.length)} couldn't be saved`, data: { failed } };
}

/** Load a document the user may change (author or admin). */
async function loadChangeable(id: unknown, action: "update" | "delete") {
  const documentId = idSchema.safeParse(id);
  if (!documentId.success) return { error: NOT_FOUND } as const;
  const ctx = await getOrgContext();
  if (!ctx) return { error: SIGNED_OUT } as const;

  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select("id, storage_path, created_by")
    .eq("id", documentId.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!data) return { error: NOT_FOUND } as const;
  if (!canChangeOwn(ctx.role, action, "documents", data.created_by === ctx.userId)) {
    return { error: "Only the person who uploaded it or an admin can do that." } as const;
  }
  return { supabase, doc: data, ctx } as const;
}

export async function renameDocument(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = renameDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const loaded = await loadChangeable(id, "update");
  if (loaded.error !== undefined) return { ok: false, message: loaded.error };

  const { data, error } = await loaded.supabase
    .from("documents")
    .update({ name: parsed.data.name })
    .eq("id", loaded.doc.id)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't rename the file. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };

  revalidateDocuments();
  return { ok: true, message: "Renamed" };
}

/** Removes the document, then its file. */
export async function deleteDocument(id: unknown): Promise<ActionResult> {
  const loaded = await loadChangeable(id, "delete");
  if (loaded.error !== undefined) return { ok: false, message: loaded.error };

  const { data, error } = await loaded.supabase.from("documents").delete().eq("id", loaded.doc.id).select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't delete the file. Try again.") };
  if (!data.length) return { ok: false, message: NOT_FOUND };
  await removeStoredFiles(loaded.supabase, [loaded.doc.storage_path]);

  revalidateDocuments();
  return { ok: true, message: "File deleted" };
}

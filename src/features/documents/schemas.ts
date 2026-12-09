import { z } from "zod";
import { idSchema } from "@/lib/validation";

/** The record a document is attached to (on a contact page it may also name one of their deals). */
export type DocumentLink = { contactId: string } | { companyId: string } | { dealId: string };

export const documentNameSchema = z
  .string()
  .trim()
  .min(1, { error: "Give the file a name" })
  .max(200, { error: "Keep it under 200 characters" });

export const renameDocumentSchema = z.object({ name: documentNameSchema });
export type RenameDocumentInput = z.infer<typeof renameDocumentSchema>;

/** Files the browser has already put in Storage, to be saved as documents. */
export const recordDocumentsSchema = z.object({
  link: z.union([
    z.object({ contactId: idSchema }),
    z.object({ companyId: idSchema }),
    z.object({ dealId: idSchema }),
  ]),
  /** Contact page only: one of the contact's deals ("" = none). */
  dealId: z.union([z.literal(""), idSchema]).optional(),
  files: z
    .array(z.object({ id: idSchema, name: documentNameSchema, storagePath: z.string().min(1).max(300) }))
    .min(1)
    .max(20),
});

export type RecordDocumentsInput = z.infer<typeof recordDocumentsSchema>;

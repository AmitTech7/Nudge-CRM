/**
 * What can be uploaded — kept in step with the "documents" bucket in
 * supabase/migrations/20261213090000_documents.sql (10 MB, same types).
 * Used by the browser (before uploading) and the server.
 */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type FileKind = "pdf" | "image" | "doc" | "sheet" | "text";

const byExtension: Record<string, { mime: string; kind: FileKind }> = {
  pdf: { mime: "application/pdf", kind: "pdf" },
  jpg: { mime: "image/jpeg", kind: "image" },
  jpeg: { mime: "image/jpeg", kind: "image" },
  png: { mime: "image/png", kind: "image" },
  webp: { mime: "image/webp", kind: "image" },
  heic: { mime: "image/heic", kind: "image" },
  heif: { mime: "image/heif", kind: "image" },
  doc: { mime: "application/msword", kind: "doc" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "doc" },
  xls: { mime: "application/vnd.ms-excel", kind: "sheet" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "sheet" },
  csv: { mime: "text/csv", kind: "sheet" },
  txt: { mime: "text/plain", kind: "text" },
};

/** For the file picker's `accept`. */
export const ACCEPT = Object.keys(byExtension).map((e) => `.${e}`).join(",");

export const ALLOWED_LABEL = "PDF, images (JPG, PNG, WebP, HEIC), Word, Excel, CSV or text";

const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** The type to upload as (from the extension, so every browser sends the same thing), or null if not allowed. */
export const uploadType = (fileName: string) => byExtension[extension(fileName)] ?? null;

/** Why a file can't be uploaded, or null when it's fine. */
export function fileProblem(file: { name: string; size: number }): string | null {
  if (!uploadType(file.name)) return `Not a supported file type. Use ${ALLOWED_LABEL}.`;
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_FILE_BYTES) return `Too big (${formatBytes(file.size)}). The limit is 10 MB.`;
  return null;
}

const mimeKinds: Record<string, FileKind> = Object.fromEntries(Object.values(byExtension).map((t) => [t.mime, t.kind]));

export const kindOfMime = (mime: string): FileKind => mimeKinds[mime] ?? "text";

/** Opens in the browser instead of downloading. */
export const isPreviewable = (mime: string) => mime === "application/pdf" || mime === "text/plain" || ["image/jpeg", "image/png", "image/webp"].includes(mime);

/** "Sale Agreement (final).pdf" → "sale-agreement-final.pdf" — safe for a Storage key. */
export function safeFileName(name: string) {
  const ext = extension(name);
  const base = name
    .slice(0, name.length - (ext ? ext.length + 1 : 0))
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/[-_.]{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .toLowerCase()
    .slice(0, 80);
  return `${base || "file"}${ext ? `.${ext}` : ""}`;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

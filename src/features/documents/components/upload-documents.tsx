"use client";

import { createContext, useContext, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useWords } from "@/components/shared/words-provider";
import { CircleAlert, CircleCheck, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { FormSheet } from "@/components/shared/form-sheet";
import { OptionSelect, type Option } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { formBehavior } from "@/lib/forms";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { recordDocuments } from "../actions";
import { ACCEPT, ALLOWED_LABEL, fileProblem, formatBytes, safeFileName, uploadType } from "../file-types";
import type { DocumentLink } from "../schemas";

const MAX_FILES = 20;

type UploadSetup = {
  organizationId: string;
  link: DocumentLink;
  /** Contact page: the contact's deals, to attach a file to one of them. */
  dealOptions: Option[];
};

const UploadContext = createContext<{ open: (files?: File[]) => void } | null>(null);

/**
 * Wraps a Documents section: files dropped anywhere on it open the upload panel with them,
 * and <UploadDocumentsButton> inside opens it empty. Must sit inside the section's <PendingRegion>.
 */
export function DocumentDropArea({ children, enabled, ...setup }: UploadSetup & { enabled: boolean; children: React.ReactNode }) {
  const [sheet, setSheet] = useState<{ open: boolean; files: File[]; key: number }>({ open: false, files: [], key: 0 });
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const open = (files: File[] = []) => setSheet((s) => ({ open: true, files, key: s.key + 1 }));
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

  const dropHandlers = enabled
    ? {
        onDragEnter: (e: React.DragEvent) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          depth.current += 1;
          setDragging(true);
        },
        onDragOver: (e: React.DragEvent) => {
          if (hasFiles(e)) e.preventDefault();
        },
        onDragLeave: () => {
          depth.current = Math.max(0, depth.current - 1);
          if (!depth.current) setDragging(false);
        },
        onDrop: (e: React.DragEvent) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          depth.current = 0;
          setDragging(false);
          open(Array.from(e.dataTransfer.files));
        },
      }
    : {};

  return (
    <UploadContext.Provider value={{ open }}>
      <div className="relative" {...dropHandlers}>
        {children}
        {dragging ? (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-xl border-2 border-dashed border-primary bg-primary/5 text-sm font-medium text-primary">
            Drop files to upload
          </div>
        ) : null}
      </div>
      {enabled ? (
        <FormSheet
          open={sheet.open}
          onOpenChange={(o) => setSheet((s) => ({ ...s, open: o }))}
          title="Upload files"
          description={`${ALLOWED_LABEL}. Up to 10 MB each.`}
        >
          {sheet.open ? (
            <UploadForm key={sheet.key} {...setup} initialFiles={sheet.files} onDone={() => setSheet((s) => ({ ...s, open: false }))} />
          ) : null}
        </FormSheet>
      ) : null}
    </UploadContext.Provider>
  );
}

/** "Upload" button for the section header / empty state. */
export function UploadDocumentsButton({ label = "Upload", variant = "default" }: { label?: string; variant?: "default" | "outline" }) {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error("UploadDocumentsButton must be inside <DocumentDropArea>.");
  return (
    <Button size="lg" variant={variant} className="h-10 px-4" onClick={() => ctx.open()}>
      <Upload aria-hidden /> {label}
    </Button>
  );
}

type Item = {
  key: string;
  file: File;
  /** Why it can't be uploaded (wrong type, too big) or why it failed. */
  problem: string | null;
  state: "ready" | "uploading" | "failed";
};

const toItem = (file: File): Item => ({ key: crypto.randomUUID(), file, problem: fileProblem(file), state: "ready" });

function UploadForm({ organizationId, link, dealOptions, initialFiles, onDone }: UploadSetup & { initialFiles: File[]; onDone: () => void }) {
  const [items, setItems] = useState<Item[]>(() => initialFiles.slice(0, MAX_FILES).map(toItem));
  const [listError, setListError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const run = useRegionAction();
  const w = useWords();
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ dealId: string | null }>({ ...formBehavior, defaultValues: { dealId: null } });

  const add = (files: File[]) => {
    setListError(null);
    setItems((current) => {
      const room = MAX_FILES - current.length;
      if (files.length > room) toast.warning(`Up to ${MAX_FILES} files at a time.`);
      return [...current, ...files.slice(0, Math.max(0, room)).map(toItem)];
    });
  };
  const update = (key: string, change: Partial<Item>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...change } : i)));

  const onSubmit = async ({ dealId }: { dealId: string | null }) => {
    // Allowed files, including ones that failed last time (a retry).
    const ready = items.filter((i) => !fileProblem(i.file));
    if (!ready.length) {
      setListError(items.length ? "None of these files can be uploaded. Remove them and choose others." : "Choose at least one file.");
      return;
    }

    // 1. Straight from the browser to Storage (private bucket, this workspace's folder).
    const supabase = createClient();
    const uploaded: { key: string; id: string; name: string; storagePath: string }[] = [];
    for (let i = 0; i < ready.length; i += 3) {
      await Promise.all(
        ready.slice(i, i + 3).map(async (item) => {
          update(item.key, { state: "uploading", problem: null });
          const id = crypto.randomUUID();
          const storagePath = `${organizationId}/${id}/${safeFileName(item.file.name)}`;
          const { error } = await supabase.storage.from("documents").upload(storagePath, item.file, {
            contentType: uploadType(item.file.name)?.mime,
            upsert: false,
          });
          if (error) return update(item.key, { state: "failed", problem: storageMessage(error.message) });
          uploaded.push({ key: item.key, id, name: item.file.name.slice(0, 200), storagePath });
        })
      );
    }
    if (!uploaded.length) return void toast.error("Nothing was uploaded. Check the files and try again.");

    // 2. Save them as documents (this refreshes the section, which shows its skeleton meanwhile).
    const result = await run(() =>
      recordDocuments({ link, dealId: dealId ?? "", files: uploaded.map(({ id, name, storagePath }) => ({ id, name, storagePath })) })
    );
    const failed = new Map((result.data?.failed ?? []).map((f) => [f.id, f.message]));
    if (!result.ok && !result.data) {
      for (const u of uploaded) update(u.key, { state: "failed", problem: result.message });
      return void toast.error(result.message);
    }
    const done = new Set(uploaded.filter((u) => !failed.has(u.id)).map((u) => u.key));
    setItems((cur) =>
      cur
        .filter((i) => !done.has(i.key))
        .map((i) => {
          const u = uploaded.find((x) => x.key === i.key);
          return u && failed.has(u.id) ? { ...i, state: "failed" as const, problem: failed.get(u.id) ?? "Couldn't save it." } : i;
        })
    );
    if (result.ok) toast.success(result.message);
    else toast.error(result.message);
    if (done.size === items.length) onDone();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      {dealOptions.length ? (
        <Field id="dealId" label={`About which ${w.deal.oneLower}?`}>
          <Controller
            control={control}
            name="dealId"
            render={({ field }) => (
              <OptionSelect
                id="dealId"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={dealOptions}
                noneLabel={`No ${w.deal.oneLower}: just the ${w.contact.oneLower}`}
                placeholder={`No ${w.deal.oneLower}: just the ${w.contact.oneLower}`}
              />
            )}
          />
        </Field>
      ) : null}

      <div
        className="grid place-items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          add(Array.from(e.dataTransfer.files));
        }}
      >
        <Upload className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">Drag files here, or</p>
        <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={isSubmitting}>
          Choose files
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose files to upload"
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {items.length ? (
        <ul className="grid gap-2" aria-label="Files to upload">
          {items.map((i) => (
            <li key={i.key} className={cn("flex items-start gap-3 rounded-lg border p-3 text-sm", i.problem && "border-destructive/40 bg-destructive/5")}>
              <StatusIcon item={i} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.file.name}</p>
                <p className={cn("text-xs", i.problem ? "text-destructive" : "text-muted-foreground")}>
                  {i.problem ?? (i.state === "uploading" ? "Uploading…" : formatBytes(i.file.size))}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${i.file.name}`}
                disabled={i.state === "uploading" || isSubmitting}
                onClick={() => setItems((cur) => cur.filter((x) => x.key !== i.key))}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {listError ? (
        <p role="alert" className="text-xs text-destructive">
          {listError}
        </p>
      ) : null}

      <SubmitButton pending={isSubmitting}>{uploadLabel(items)}</SubmitButton>
    </form>
  );
}

function uploadLabel(items: Item[]) {
  const n = items.filter((i) => !fileProblem(i.file)).length;
  return n > 1 ? `Upload ${n} files` : "Upload";
}

function StatusIcon({ item }: { item: Item }) {
  if (item.state === "uploading") return <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />;
  if (item.problem) return <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />;
  return <CircleCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />;
}

/** Storage's error text → something friendly. */
function storageMessage(message: string) {
  const m = message.toLowerCase();
  if (m.includes("size") || m.includes("too large")) return "Too big. The limit is 10 MB.";
  if (m.includes("mime") || m.includes("type")) return `Not a supported file type. Use ${ALLOWED_LABEL}.`;
  if (m.includes("policy") || m.includes("unauthorized") || m.includes("permission")) return "You can't upload here. Refresh and try again.";
  return "Upload failed. Check your connection and try again.";
}

"use client";

import { useMemo, useState } from "react";
import { CircleAlert, CircleCheck, Download, FileUp, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { OptionSelect } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { fileSlug, parseCsv, toCsv } from "@/lib/csv";
import { useWords } from "@/components/shared/words-provider";
import type { CustomField } from "@/features/custom-fields/schemas";
import { importBatch } from "../actions";
import {
  checkRecord,
  guessMapping,
  IMPORT_BATCH,
  importFieldsFor,
  importNoun,
  importTemplateFor,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  missingFields,
  pickFields,
  type ImportKind,
  type RowResult,
} from "../fields";

type Loaded = { fileName: string; headers: string[]; rows: string[][] };
type Step = "file" | "map" | "importing" | "done";

/** Save text as a file in the browser (template / problem rows). */
function saveCsv(rows: string[][], fileName: string) {
  const blob = new Blob([`﻿${toCsv(rows)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function ImportWizard({ kind, customFields, onDone }: { kind: ImportKind; customFields: CustomField[]; onDone: () => void }) {
  const w = useWords();
  const noun = importNoun(kind, w);
  const fields = useMemo(() => importFieldsFor(kind, customFields, w), [kind, customFields, w]);
  const [step, setStep] = useState<Step>("file");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<RowResult[]>([]);
  const run = useRegionAction();

  // ── Step 1: file ───────────────────────────────────────────
  const readFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name) && !file.type.includes("csv")) return setFileError("Choose a .csv file. In Excel: File → Save as → CSV.");
    if (file.size > MAX_IMPORT_BYTES) return setFileError("This file is over 2 MB. Split it into smaller files.");
    const cells = parseCsv(await file.text());
    if (cells.length < 2) return setFileError("This file has no rows to import. The first row should be the column names.");
    const [headers, ...rows] = cells;
    if (rows.length > MAX_IMPORT_ROWS) return setFileError(`This file has ${rows.length.toLocaleString()} rows. Import at most ${MAX_IMPORT_ROWS.toLocaleString()} at a time.`);
    setLoaded({ fileName: file.name, headers: headers.map((h, i) => h.trim() || `Column ${i + 1}`), rows });
    setMapping(guessMapping(kind, headers, customFields, w));
    setStep("map");
  };

  // ── Step 2: match + check ──────────────────────────────────
  const checked = useMemo(() => {
    if (!loaded) return [];
    return loaded.rows.map((cells, index) => {
      const record = pickFields(kind, mapping, cells, customFields);
      return { index, cells, record, check: checkRecord(kind, record, customFields) };
    });
  }, [loaded, mapping, kind, customFields]);
  const missing = missingFields(kind, mapping, w);
  const ready = checked.filter((r) => r.check.ok);
  const invalid = checked.filter((r) => !r.check.ok);

  const columnOptions = (loaded?.headers ?? []).map((h, i) => {
    const sample = loaded?.rows.find((r) => r[i]?.trim())?.[i]?.trim();
    return { value: String(i), label: sample ? `${h}  (e.g. ${sample.slice(0, 24)})` : h };
  });

  // ── Step 3: import in batches ──────────────────────────────
  const startImport = async () => {
    if (!ready.length) return;
    setStep("importing");
    setProgress(0);
    const all: RowResult[] = [];
    for (let start = 0; start < ready.length; start += IMPORT_BATCH) {
      const batch = ready.slice(start, start + IMPORT_BATCH);
      const result = await run(() => importBatch(kind, batch.map((r) => r.record)));
      if (!result.ok || !result.data) {
        toast.error(result.message);
        while (all.length < ready.length) all.push({ status: "error", message: "Not imported: the import stopped" });
        break;
      }
      all.push(...result.data.results);
      setProgress(Math.min(ready.length, start + batch.length));
    }
    setResults(all);
    setStep("done");
  };

  // ── Report ─────────────────────────────────────────────────
  const added = results.filter((r) => r.status === "added").length;
  const duplicates = results.filter((r) => r.status === "duplicate").length;
  const failed = results.filter((r) => r.status === "error").length + invalid.length;
  const warnings = results.filter((r) => r.status === "added" && r.warning).length;

  const downloadProblems = () => {
    if (!loaded) return;
    const problems: string[][] = [[...loaded.headers, "Problem"]];
    invalid.forEach((r) => problems.push([...r.cells, r.check.ok ? "" : r.check.message]));
    ready.forEach((r, i) => {
      const res = results[i];
      if (!res) return;
      if (res.status !== "added") problems.push([...r.cells, res.message ?? (res.status === "duplicate" ? "Already exists" : "Not imported")]);
      else if (res.warning) problems.push([...r.cells, `Imported. ${res.warning}`]);
    });
    saveCsv(problems, `${kind}-import-problems.csv`);
  };

  if (step === "file") {
    return (
      <div className="grid gap-5">
        <label
          htmlFor="import-file"
          className="grid cursor-pointer justify-items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors hover:border-primary/60 hover:bg-muted/40 focus-within:border-primary"
        >
          <FileUp className="size-8 text-muted-foreground" aria-hidden />
          <span className="font-medium">Choose a CSV file</span>
          <span className="text-xs text-muted-foreground">Up to {MAX_IMPORT_ROWS.toLocaleString()} rows, 2 MB. First row = column names.</span>
          <input
            id="import-file"
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-describedby={fileError ? "import-file-error" : undefined}
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
        </label>
        {fileError ? (
          <p id="import-file-error" role="alert" className="text-sm text-destructive">
            {fileError}
          </p>
        ) : null}
        <div className="grid gap-1 text-sm text-muted-foreground">
          <p>Columns Nudge understands: {fields.map((f) => f.label.replace(/ \(.*\)/, "")).join(", ")}.</p>
          <p>Email and phone are required{kind === "contacts" ? ", plus a first name or full name" : `, plus the ${w.company.oneLower} name`}.</p>
        </div>
        <Button type="button" variant="outline" className="w-fit" onClick={() => saveCsv(importTemplateFor(kind, customFields, w), `${fileSlug(noun.many, kind)}-template.csv`)}>
          <Download aria-hidden /> Download template
        </Button>
      </div>
    );
  }

  if (step === "map" && loaded) {
    return (
      <div className="grid gap-5">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{loaded.fileName}</span> · {plural(loaded.rows.length, "row", "rows")}. Check which column
          goes where.
        </p>

        <div className="grid gap-3">
          {fields.map((field) => (
            <div key={field.key} className="grid gap-1.5 sm:grid-cols-[10rem_1fr] sm:items-center">
              <Label htmlFor={`map-${field.key}`} className="gap-0.5">
                {field.label}
                {field.required ? <span className="text-destructive" aria-hidden>*</span> : null}
              </Label>
              <OptionSelect
                id={`map-${field.key}`}
                value={mapping[field.key] == null ? null : String(mapping[field.key])}
                onChange={(v) => setMapping((m) => ({ ...m, [field.key]: v == null ? null : Number(v) }))}
                options={columnOptions}
                noneLabel="Don't import"
                placeholder="Don't import"
              />
            </div>
          ))}
        </div>

        {missing.length ? (
          <p role="alert" className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Choose a column for: {missing.join(", ")}.
          </p>
        ) : (
          <div role="status" className="grid gap-2 rounded-lg border p-3 text-sm">
            <p className="flex items-center gap-2">
              <CircleCheck className="size-4 text-green-600 dark:text-green-400" aria-hidden />
              {plural(ready.length, `${noun.one} ready`, `${noun.many} ready`)}
            </p>
            {invalid.length ? (
              <>
                <p className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <TriangleAlert className="size-4" aria-hidden />
                  {plural(invalid.length, "row has problems", "rows have problems")} and will be skipped:
                </p>
                <ul className="grid gap-0.5 pl-6 text-xs text-muted-foreground">
                  {invalid.slice(0, 5).map((r) => (
                    <li key={r.index}>
                      Row {r.index + 2}: {r.check.ok ? "" : r.check.message}
                    </li>
                  ))}
                  {invalid.length > 5 ? <li>…and {invalid.length - 5} more (listed in the report after import)</li> : null}
                </ul>
              </>
            ) : null}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="button" className="h-10 px-6" disabled={missing.length > 0 || ready.length === 0} onClick={() => void startImport()}>
            Import {plural(ready.length, noun.one, noun.many)}
          </Button>
          <Button type="button" variant="outline" className="h-10" onClick={() => setStep("file")}>
            Choose another file
          </Button>
        </div>
      </div>
    );
  }

  if (step === "importing") {
    return (
      <div role="status" className="grid justify-items-center gap-3 py-10 text-center">
        <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
        <p className="font-medium">Importing…</p>
        <p className="text-sm text-muted-foreground">
          {progress.toLocaleString()} of {ready.length.toLocaleString()} done. Keep this panel open.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div role="status" className="grid gap-2 rounded-lg border p-4 text-sm">
        <p className="flex items-center gap-2 text-base font-medium">
          <CircleCheck className="size-5 text-green-600 dark:text-green-400" aria-hidden /> Added {plural(added, noun.one, noun.many)}
        </p>
        {duplicates ? <p className="text-muted-foreground">Skipped {plural(duplicates, "row", "rows")}: already exists (same email or phone).</p> : null}
        {failed ? <p className="text-amber-700 dark:text-amber-300">{plural(failed, "row", "rows")} had problems and weren&apos;t imported.</p> : null}
        {warnings ? <p className="text-muted-foreground">{plural(warnings, "row was", "rows were")} imported with a note (e.g. {w.company.oneLower} or owner not found).</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {duplicates || failed || warnings ? (
          <Button type="button" variant="outline" className="h-10" onClick={downloadProblems}>
            <Download aria-hidden /> Download problem rows
          </Button>
        ) : null}
        <Button type="button" className="h-10 px-6" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

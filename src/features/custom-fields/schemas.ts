import { z } from "zod";
import type { Json } from "@/types/database";

/**
 * Custom fields: a workspace's own extra fields on contacts, companies and deals.
 * Values are stored in each record's `custom_data` (jsonb), keyed by the field's `key`.
 * Shared by the browser (forms) and the server (actions, import, export): one set of rules.
 */

export const customFieldEntities = [
  { value: "contact", label: "Contacts" },
  { value: "company", label: "Companies" },
  { value: "deal", label: "Deals" },
] as const;
export type CustomFieldEntity = (typeof customFieldEntities)[number]["value"];

export const toEntity = (v: string | null | undefined): CustomFieldEntity =>
  v === "company" || v === "deal" ? v : "contact";

/** Must match the `custom_fields.type` check constraint. */
export const customFieldTypes = [
  { value: "text", label: "Text", hint: "A short answer, like a reference number." },
  { value: "long_text", label: "Long text", hint: "A few lines, like requirements or directions." },
  { value: "number", label: "Number", hint: "Any number, like rooms or travellers." },
  { value: "money", label: "Money", hint: "An amount in your workspace currency, like a budget." },
  { value: "date", label: "Date", hint: "A day, like a move-in or travel date." },
  { value: "select", label: "Dropdown", hint: "Pick one from your list of choices." },
  { value: "multi_select", label: "Multi-select", hint: "Tick any number from your list of choices." },
  { value: "checkbox", label: "Yes/No", hint: "A tick box, like “Has pets” or “Pre-approved loan”." },
  { value: "url", label: "Link", hint: "A web address, like a listing or a drive folder." },
] as const;
export type CustomFieldType = (typeof customFieldTypes)[number]["value"];

const typeIds = customFieldTypes.map((t) => t.value) as [CustomFieldType, ...CustomFieldType[]];
export const toFieldType = (v: string): CustomFieldType =>
  (typeIds as readonly string[]).includes(v) ? (v as CustomFieldType) : "text";
export const fieldTypeLabel = (t: CustomFieldType) => customFieldTypes.find((x) => x.value === t)?.label ?? "Text";
export const hasChoices = (t: CustomFieldType) => t === "select" || t === "multi_select";

export const MAX_FIELDS = 25;
export const MAX_LIST_FIELDS = 3;
export const MAX_CHOICES = 50;

export type CustomField = {
  id: string;
  entity: CustomFieldEntity;
  key: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  showInList: boolean;
  position: number;
};

// ── The field definition form (Settings) ─────────────────────────────

/** Choices are typed one per line. */
export const splitChoices = (text: string) => [...new Set(text.split(/\r?\n/).map((c) => c.trim()).filter(Boolean))];

export const customFieldSchema = z
  .object({
    label: z.string().trim().min(1, { error: "Give the field a name" }).max(60, { error: "Keep it under 60 characters" }),
    type: z.enum(typeIds, { error: "Choose a type" }),
    choices: z.string().max(4000, { error: "That's too many choices" }),
    required: z.boolean(),
    showInList: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!hasChoices(v.type)) return;
    const choices = splitChoices(v.choices);
    if (choices.length === 0) ctx.addIssue({ code: "custom", path: ["choices"], message: "Add at least one choice" });
    else if (choices.length > MAX_CHOICES) ctx.addIssue({ code: "custom", path: ["choices"], message: `Use at most ${MAX_CHOICES} choices` });
    else if (choices.some((c) => c.length > 60)) ctx.addIssue({ code: "custom", path: ["choices"], message: "Keep each choice under 60 characters" });
    else if (new Set(choices.map((c) => c.toLowerCase())).size !== choices.length) {
      ctx.addIssue({ code: "custom", path: ["choices"], message: "Each choice can appear only once" });
    }
  });

export type CustomFieldInput = z.infer<typeof customFieldSchema>;

export const emptyCustomField: CustomFieldInput = { label: "", type: "text", choices: "", required: false, showInList: false };

export const customFieldToInput = (f: CustomField): CustomFieldInput => ({
  label: f.label,
  type: f.type,
  choices: f.options.join("\n"),
  required: f.required,
  showInList: f.showInList,
});

/** "Move-in date" → "move_in_date". Must match the `custom_fields.key` check. */
export function fieldKeyFrom(label: string, taken: Set<string>): string {
  let base = label
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  if (!/^[a-z]/.test(base)) base = `field_${base}`.replace(/_+$/, "").slice(0, 32);
  let key = base;
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
  return key;
}

// ── Values in record forms ───────────────────────────────────────────

/** What a custom field holds while a form is open: text inputs are strings, Yes/No is a boolean, multi-select a list. */
export type CustomFormValue = string | boolean | string[];
export type CustomFormValues = Record<string, CustomFormValue>;

/** Loose shape the record schemas accept; the real checks need the field list (buildCustomValuesSchema). */
export const customValuesSchema = z.record(
  z.string().max(40),
  z.union([z.string().max(5000), z.boolean(), z.array(z.string().max(500)).max(MAX_CHOICES)])
);

const isObject = (v: unknown): v is Record<string, Json | undefined> => !!v && typeof v === "object" && !Array.isArray(v);

/** A record's stored `custom_data` → the values its form starts with. */
export function customDataToForm(fields: CustomField[], data: Json | undefined): CustomFormValues {
  const stored = isObject(data) ? data : {};
  const values: CustomFormValues = {};
  for (const f of fields) {
    const v = stored[f.key];
    if (f.type === "checkbox") values[f.key] = v === true;
    else if (f.type === "multi_select") values[f.key] = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    else values[f.key] = typeof v === "string" || typeof v === "number" ? String(v) : "";
  }
  return values;
}

const NUMBER_RE = /^-?\d{1,15}(\.\d{1,6})?$/;
const MONEY_RE = /^\d{1,13}(\.\d{1,2})?$/;
const stripNumber = (v: string) => v.replace(/[,\s]/g, "");

export function isValidIsoDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** "example.com/x" → "https://example.com/x"; null when it isn't a web address. */
export function normalizeUrl(v: string): string | null {
  const text = v.trim();
  if (!text || /\s/.test(text) || text.length > 500) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return withScheme;
  } catch {
    return null;
  }
}

/** Choices a value may use: the field's choices + what the record already had (renamed choices keep working). */
const allowedChoices = (field: CustomField, current: CustomFormValue | undefined) =>
  new Set([...field.options, ...(Array.isArray(current) ? current : typeof current === "string" && current ? [current] : [])]);

/**
 * Checks for every custom field of a form. `current` = the record's saved values (edit forms),
 * so a choice that was removed from the list later can stay on the records that have it.
 */
export function buildCustomValuesSchema(fields: CustomField[], current: CustomFormValues = {}) {
  const shape: Record<string, z.ZodType<CustomFormValue>> = {};
  for (const f of fields) {
    const need = f.required ? `Fill in ${f.label}` : null;
    const text = (max: number) =>
      z.string().trim().max(max, { error: `Keep it under ${max} characters` }).refine((v) => !need || v !== "", { error: need ?? "" });

    switch (f.type) {
      case "text":
        shape[f.key] = text(500);
        break;
      case "long_text":
        shape[f.key] = text(5000);
        break;
      case "number":
        shape[f.key] = text(40).refine((v) => v === "" || NUMBER_RE.test(stripNumber(v)), { error: "Enter a number like 3 or 2.5" });
        break;
      case "money":
        shape[f.key] = text(40).refine((v) => v === "" || MONEY_RE.test(stripNumber(v)), { error: "Enter an amount like 12500 or 12500.50" });
        break;
      case "date":
        shape[f.key] = text(10).refine((v) => v === "" || isValidIsoDate(v), { error: "Enter a valid date" });
        break;
      case "url":
        shape[f.key] = text(500).refine((v) => v === "" || normalizeUrl(v) !== null, { error: "Enter a web address like example.com" });
        break;
      case "select": {
        const allowed = allowedChoices(f, current[f.key]);
        shape[f.key] = text(500).refine((v) => v === "" || allowed.has(v), { error: "Pick one of the choices" });
        break;
      }
      case "multi_select": {
        const allowed = allowedChoices(f, current[f.key]);
        shape[f.key] = z
          .array(z.string())
          .max(MAX_CHOICES)
          .refine((v) => v.every((x) => allowed.has(x)), { error: "Pick from the choices" })
          .refine((v) => !need || v.length > 0, { error: need ?? "" });
        break;
      }
      case "checkbox":
        shape[f.key] = z.boolean();
        break;
    }
  }
  return z.object(shape);
}

/**
 * A record form's schema with the real custom-field checks in place of the loose `custom` record.
 * Same schema in the browser and in the action (the action builds it from the fields it loads).
 */
export function withCustomFields<S extends z.ZodObject>(schema: S, fields: CustomField[], current?: CustomFormValues): S {
  return schema.extend({ custom: buildCustomValuesSchema(fields, current ?? {}) }) as unknown as S;
}

/** Form values → what's stored in `custom_data`. Empty values are left out. */
export function formToCustomData(fields: CustomField[], values: CustomFormValues): Record<string, Json> {
  const data: Record<string, Json> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (v === undefined) continue;
    if (f.type === "checkbox") {
      if (typeof v === "boolean") data[f.key] = v;
      continue;
    }
    if (f.type === "multi_select") {
      if (Array.isArray(v) && v.length) data[f.key] = [...new Set(v)];
      continue;
    }
    if (typeof v !== "string") continue;
    const t = v.trim();
    if (!t) continue;
    if (f.type === "number" || f.type === "money") data[f.key] = Number(stripNumber(t));
    else if (f.type === "url") data[f.key] = normalizeUrl(t) ?? t;
    else data[f.key] = t;
  }
  return data;
}

// ── Reading stored values (detail pages, lists, export) ─────────────

export type StoredValue = string | number | boolean | string[];

/** The stored value of one field, or null when there is none (or it has the wrong shape). */
export function storedValue(field: CustomField, data: Json | undefined): StoredValue | null {
  if (!isObject(data)) return null;
  const v = data[field.key];
  switch (field.type) {
    case "checkbox":
      return typeof v === "boolean" ? v : null;
    case "number":
    case "money":
      return typeof v === "number" ? v : null;
    case "multi_select":
      return Array.isArray(v) && v.length ? v.filter((x): x is string => typeof x === "string") : null;
    default:
      return typeof v === "string" && v ? v : null;
  }
}

// ── CSV ──────────────────────────────────────────────────────────────

/** A stored value as one CSV cell. */
export function customValueToCsv(field: CustomField, data: Json | undefined): string | number | null {
  const v = storedValue(field, data);
  if (v === null) return null;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.join("; ");
  return v;
}

const YES = new Set(["yes", "y", "true", "1", "ticked", "checked", "x"]);
const NO = new Set(["no", "n", "false", "0", "unticked", "unchecked"]);

/** "07/12/2026" or "07-12-2026" (day first) or "2026-12-07" → "2026-12-07". */
function importDate(text: string): string | null {
  if (isValidIsoDate(text)) return text;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isValidIsoDate(iso) ? iso : null;
}

const matchChoice = (field: CustomField, text: string) => field.options.find((o) => o.toLowerCase() === text.toLowerCase());

/** One CSV cell → a stored value. Empty cells are skipped (`value: undefined`). */
export function parseImportValue(field: CustomField, raw: string): { ok: true; value?: Json } | { ok: false; message: string } {
  const text = raw.trim();
  if (!text) return { ok: true };
  const bad = (hint: string) => ({ ok: false as const, message: `${field.label}: "${text.slice(0, 30)}" ${hint}` });
  switch (field.type) {
    case "text":
      return text.length > 500 ? bad("is over 500 characters") : { ok: true, value: text };
    case "long_text":
      return text.length > 5000 ? bad("is over 5000 characters") : { ok: true, value: text };
    case "number": {
      const n = stripNumber(text);
      return NUMBER_RE.test(n) ? { ok: true, value: Number(n) } : bad("isn't a number");
    }
    case "money": {
      const n = stripNumber(text).replace(/^[^\d]+/, "");
      return MONEY_RE.test(n) ? { ok: true, value: Number(n) } : bad("isn't an amount");
    }
    case "date": {
      const d = importDate(text);
      return d ? { ok: true, value: d } : bad("isn't a date (use 2026-12-07 or 07/12/2026)");
    }
    case "url": {
      const u = normalizeUrl(text);
      return u ? { ok: true, value: u } : bad("isn't a web address");
    }
    case "checkbox": {
      const t = text.toLowerCase();
      return YES.has(t) ? { ok: true, value: true } : NO.has(t) ? { ok: true, value: false } : bad("should be Yes or No");
    }
    case "select": {
      const c = matchChoice(field, text);
      return c ? { ok: true, value: c } : bad(`isn't one of the choices (${field.options.slice(0, 5).join(", ")}${field.options.length > 5 ? "…" : ""})`);
    }
    case "multi_select": {
      const parts = [...new Set(text.split(/[;,|]/).map((p) => p.trim()).filter(Boolean))];
      const picked: string[] = [];
      for (const p of parts) {
        const c = matchChoice(field, p);
        if (!c) return { ok: false, message: `${field.label}: "${p.slice(0, 30)}" isn't one of the choices` };
        picked.push(c);
      }
      return picked.length ? { ok: true, value: picked } : { ok: true };
    }
  }
}

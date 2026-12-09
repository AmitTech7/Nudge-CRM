import { z } from "zod";
import { contactSources } from "@/features/contacts/schemas";
import { optionalText, requiredEmail, requiredPhone } from "@/lib/validation";
import { parseImportValue, type CustomField } from "@/features/custom-fields/schemas";
import type { Json } from "@/types/database";
import { DEFAULT_WORDS, type Words } from "@/lib/labels";

/**
 * What can be imported, and how a CSV row becomes a record.
 * Shared by the browser (column matching + preview) and the server action (checks again).
 */

export type ImportKind = "contacts" | "companies";

export type ImportField = {
  key: string;
  label: string;
  required?: boolean;
  /** Header names that match this field automatically (compared without spaces / punctuation). */
  aliases: string[];
};

export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const IMPORT_BATCH = 500;

const contactFields = (w: Words): ImportField[] => [
  { key: "firstName", label: "First name", aliases: ["firstname", "first", "givenname", "forename"] },
  { key: "lastName", label: "Last name", aliases: ["lastname", "last", "surname", "familyname"] },
  { key: "fullName", label: "Full name", aliases: ["name", "fullname", "contactname", "contact", "customername", "clientname", ...renamed(w.contact.one, "name")] },
  { key: "email", label: "Email", required: true, aliases: ["email", "emailaddress", "mail", "emailid"] },
  { key: "phone", label: "Phone", required: true, aliases: ["phone", "mobile", "phonenumber", "mobilenumber", "mobileno", "phoneno", "cell", "whatsapp", "contactnumber", "tel", "telephone"] },
  { key: "company", label: w.company.one, aliases: ["company", "companyname", "organization", "organisation", "business", "account", ...renamed(w.company.one, "name")] },
  { key: "source", label: "Source", aliases: ["source", "leadsource", "channel"] },
  { key: "tags", label: "Tags", aliases: ["tags", "tag", "labels", "label", "groups"] },
  { key: "owner", label: "Owner (team member email)", aliases: ["owner", "owneremail", "assignedto", "salesperson", "agent"] },
];

const companyFields = (w: Words): ImportField[] => [
  { key: "name", label: `${w.company.one} name`, required: true, aliases: ["name", "companyname", "company", "business", "organization", "organisation", "account", ...renamed(w.company.one, "name")] },
  { key: "website", label: "Website", aliases: ["website", "url", "web", "site", "domain"] },
  { key: "email", label: "Email", required: true, aliases: ["email", "emailaddress", "mail", "emailid"] },
  { key: "phone", label: "Phone", required: true, aliases: ["phone", "mobile", "phonenumber", "mobilenumber", "phoneno", "tel", "telephone"] },
  { key: "address", label: "Address", aliases: ["address", "location", "fulladdress", "street"] },
  { key: "tags", label: "Tags", aliases: ["tags", "tag", "labels", "label", "groups"] },
  { key: "owner", label: "Owner (team member email)", aliases: ["owner", "owneremail", "assignedto", "salesperson", "agent"] },
];

/**
 * Built-in fields, named with the workspace's words. Headers with the default words ("Company")
 * and the renamed ones ("Account", "Account name") both match, so old files keep working.
 */
export function importFields(kind: ImportKind, w: Words = DEFAULT_WORDS): ImportField[] {
  return kind === "contacts" ? contactFields(w) : companyFields(w);
}

/** "contact" / "contacts" (or the workspace's own words) for import copy. */
export const importNoun = (kind: ImportKind, w: Words = DEFAULT_WORDS) => {
  const term = kind === "contacts" ? w.contact : w.company;
  return { one: term.oneLower, many: term.manyLower, One: term.one, Many: term.many };
};

/** Example file: headers + one sample row. */
export function importTemplate(kind: ImportKind, w: Words = DEFAULT_WORDS): string[][] {
  return kind === "contacts"
    ? [
        ["First name", "Last name", "Email", "Phone", w.company.one, "Source", "Tags", "Owner"],
        ["Siya", "Rao", "siya@example.com", "+91 98765 43210", "Globex", "Website", "vip; buyer", ""],
      ]
    : [
        [`${w.company.one} name`, "Website", "Email", "Phone", "Address", "Tags", "Owner"],
        ["Globex", "globex.example", "hello@globex.example", "+91 80000 00001", "MG Road, Bengaluru", "builder", ""],
      ];
}

const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Header aliases for a renamed word: "Account" → "account", "accountname". Empty for non-Latin words. */
function renamed(word: string, suffix: string): string[] {
  const base = normalizeHeader(word);
  return base ? [base, `${base}${suffix}`] : [];
}

/** Custom fields are imported under "custom:<key>". */
const CUSTOM_PREFIX = "custom:";

/** The built-in fields + the workspace's custom fields for this record type. */
export function importFieldsFor(kind: ImportKind, custom: CustomField[] = [], w: Words = DEFAULT_WORDS): ImportField[] {
  const builtIn = importFields(kind, w);
  const taken = new Set(builtIn.flatMap((f) => f.aliases));
  return [
    ...builtIn,
    ...custom.map((f) => ({
      key: `${CUSTOM_PREFIX}${f.key}`,
      label: f.label,
      aliases: [normalizeHeader(f.label), normalizeHeader(f.key)].filter((a) => a && !taken.has(a)),
    })),
  ];
}

/** Example file: headers + one sample row, with a column per custom field. */
export function importTemplateFor(kind: ImportKind, custom: CustomField[] = [], w: Words = DEFAULT_WORDS): string[][] {
  const [headers, sample] = importTemplate(kind, w);
  return [
    [...headers, ...custom.map((f) => f.label)],
    [...sample, ...custom.map((f) => (f.type === "select" || f.type === "multi_select" ? (f.options[0] ?? "") : f.type === "checkbox" ? "Yes" : ""))],
  ];
}

/** Field key → column index, guessed from the header row. Each column is used once. */
export function guessMapping(
  kind: ImportKind,
  headers: string[],
  custom: CustomField[] = [],
  w: Words = DEFAULT_WORDS
): Record<string, number | null> {
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();
  const mapping: Record<string, number | null> = {};
  for (const field of importFieldsFor(kind, custom, w)) {
    const index = normalized.findIndex((h, i) => !used.has(i) && field.aliases.includes(h));
    mapping[field.key] = index >= 0 ? index : null;
    if (index >= 0) used.add(index);
  }
  // "Name" alone is a full name only when there are no first/last name columns.
  if (kind === "contacts" && mapping.firstName != null && mapping.fullName != null) mapping.fullName = null;
  return mapping;
}

/** Which required fields still have no column. Contacts need first name or full name. */
export function missingFields(kind: ImportKind, mapping: Record<string, number | null>, w: Words = DEFAULT_WORDS): string[] {
  const missing = importFields(kind, w).filter((f) => f.required && mapping[f.key] == null).map((f) => f.label);
  if (kind === "contacts" && mapping.firstName == null && mapping.fullName == null) missing.unshift("First name or Full name");
  return missing;
}

/** Row cells → { fieldKey: value } using the mapping. */
export function pickFields(
  kind: ImportKind,
  mapping: Record<string, number | null>,
  cells: string[],
  custom: CustomField[] = []
): Record<string, string> {
  const record: Record<string, string> = {};
  for (const field of importFieldsFor(kind, custom)) {
    const index = mapping[field.key];
    record[field.key] = index == null ? "" : (cells[index] ?? "").trim();
  }
  return record;
}

// ── Checking one record ────────────────────────────────────────

const tagsFromText = z
  .string()
  .max(400)
  .transform((v) => [...new Set(v.split(/[;,|]/).map((t) => t.trim().toLowerCase()).filter(Boolean))])
  .pipe(z.array(z.string().max(30, { error: "Tags must be under 30 characters" })).max(10, { error: "Use at most 10 tags" }));

const sourceFromText = z.string().transform((v, ctx) => {
  const text = v.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!text) return null;
  const match = contactSources.find((s) => s.value === text || s.label.toLowerCase().replace(/[\s-]+/g, "_") === text);
  if (!match) {
    ctx.addIssue({ code: "custom", message: `Unknown source "${v.trim().slice(0, 30)}" (use ${contactSources.map((s) => s.label).join(", ")})` });
    return z.NEVER;
  }
  return match.value;
});

const ownerEmail = optionalText(255);

const contactImportSchema = z.object({
  firstName: z.string().trim().min(1, { error: "First name is missing" }).max(60, { error: "First name is over 60 characters" }),
  lastName: optionalText(60),
  email: requiredEmail,
  phone: requiredPhone,
  company: optionalText(160),
  source: sourceFromText,
  tags: tagsFromText,
  owner: ownerEmail,
});

const companyImportSchema = z.object({
  name: z.string().trim().min(1, { error: "Name is missing" }).max(160, { error: "Name is over 160 characters" }),
  website: optionalText(255),
  email: requiredEmail,
  phone: requiredPhone,
  address: optionalText(500),
  tags: tagsFromText,
  owner: ownerEmail,
});

export type ContactImport = z.infer<typeof contactImportSchema>;
export type CompanyImport = z.infer<typeof companyImportSchema>;

export type CheckedRecord =
  | { ok: true; kind: "contacts"; value: ContactImport; custom: Record<string, Json> }
  | { ok: true; kind: "companies"; value: CompanyImport; custom: Record<string, Json> }
  | { ok: false; message: string };

/** Custom values of one record, checked by type. Empty cells are skipped; "required" isn't enforced on import. */
function checkCustom(record: Record<string, string>, custom: CustomField[]): { ok: true; values: Record<string, Json> } | { ok: false; message: string } {
  const values: Record<string, Json> = {};
  for (const f of custom) {
    const parsed = parseImportValue(f, record[`${CUSTOM_PREFIX}${f.key}`] ?? "");
    if (!parsed.ok) return parsed;
    if (parsed.value !== undefined) values[f.key] = parsed.value;
  }
  return { ok: true, values };
}

/** Check one record. A lone "Full name" is split into first + last name. */
export function checkRecord(kind: ImportKind, record: Record<string, string>, custom: CustomField[] = []): CheckedRecord {
  const base = checkBase(kind, record);
  if (!base.ok) return base;
  const extra = checkCustom(record, custom);
  if (!extra.ok) return extra;
  return { ...base, custom: extra.values };
}

type BaseChecked =
  | { ok: true; kind: "contacts"; value: ContactImport }
  | { ok: true; kind: "companies"; value: CompanyImport }
  | { ok: false; message: string };

function checkBase(kind: ImportKind, record: Record<string, string>): BaseChecked {
  if (kind === "contacts") {
    let { firstName = "", lastName = "" } = record;
    const fullName = (record.fullName ?? "").trim().replace(/\s+/g, " ");
    if (!firstName.trim() && fullName) {
      const [first, ...rest] = fullName.split(" ");
      firstName = first;
      lastName = lastName.trim() || rest.join(" ");
    }
    const parsed = contactImportSchema.safeParse({ ...record, firstName, lastName });
    return parsed.success ? { ok: true, kind, value: parsed.data } : { ok: false, message: firstIssue(parsed.error) };
  }
  const parsed = companyImportSchema.safeParse(record);
  return parsed.success ? { ok: true, kind, value: parsed.data } : { ok: false, message: firstIssue(parsed.error) };
}

function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue?.message ?? "Some values are invalid";
}

/** What happened to one row. */
export type RowResult = { status: "added" | "duplicate" | "error"; message?: string; warning?: string };

import { z } from "zod";

/**
 * "Words we use": each workspace can rename Contact / Company / Deal (e.g. Contact → Client, Deal → Trip).
 * Stored in organizations.labels; a missing entity means the default words.
 * Pure (no I/O) — used on the server and in the browser.
 *
 * Usage: `const w = wordsFrom(labels)` → `Add ${w.contact.one}`, `No ${w.deal.manyLower} yet`, `Pick ${w.company.aOne}`.
 * URLs, database names and the public lead form never change.
 */

export const labelEntities = ["contact", "company", "deal"] as const;
export type LabelEntity = (typeof labelEntities)[number];

export type LabelPair = { one: string; many: string };
export type Labels = Record<LabelEntity, LabelPair>;

export const DEFAULT_LABELS: Labels = {
  contact: { one: "Contact", many: "Contacts" },
  company: { one: "Company", many: "Companies" },
  deal: { one: "Deal", many: "Deals" },
};

export const MAX_LABEL_LENGTH = 24;

/** Same rule as the database check: letters and numbers, single spaces, ' & and -. */
const WORD_RE = /^[\p{L}\p{N}](?:[\p{L}\p{N}'’&-]| (?! ))*$/u;

const wordSchema = z
  .string()
  .trim()
  .min(1, { error: "Enter a word" })
  .max(MAX_LABEL_LENGTH, { error: `Keep it under ${MAX_LABEL_LENGTH + 1} characters` })
  .regex(WORD_RE, { error: "Use letters, numbers, spaces, - ' or & only" });

const pairSchema = z.object({ one: wordSchema, many: wordSchema });

/** The "Words we use" form (and the Server Action). */
export const labelsSchema = z
  .object({ contact: pairSchema, company: pairSchema, deal: pairSchema })
  .superRefine((v, ctx) => {
    // Two things with the same name would be confusing (e.g. contacts and companies both "Clients").
    const seen = new Map<string, LabelEntity>();
    for (const entity of labelEntities) {
      for (const form of ["one", "many"] as const) {
        const key = v[entity][form].toLocaleLowerCase();
        const owner = seen.get(key);
        if (owner && owner !== entity) {
          ctx.addIssue({ code: "custom", path: [entity, form], message: `Already used for ${DEFAULT_LABELS[owner].many.toLowerCase()}` });
        } else seen.set(key, entity);
      }
    }
  });

export type LabelsInput = z.infer<typeof labelsSchema>;

/** Whatever is stored (possibly partial or invalid) → a full set, falling back to the defaults. */
export function parseLabels(raw: unknown): Labels {
  const out: Labels = { ...DEFAULT_LABELS };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const record = raw as Record<string, unknown>;
  for (const entity of labelEntities) {
    const pair = pairSchema.safeParse(record[entity]);
    if (pair.success) out[entity] = pair.data;
  }
  return out;
}

/** Only the entities that differ from the defaults — what gets stored ('{}' = all defaults). */
export function labelsToStore(labels: Labels): Partial<Labels> {
  const out: Partial<Labels> = {};
  for (const entity of labelEntities) {
    const { one, many } = labels[entity];
    const d = DEFAULT_LABELS[entity];
    if (one !== d.one || many !== d.many) out[entity] = { one, many };
  }
  return out;
}

export const isDefaultLabels = (labels: Labels) => Object.keys(labelsToStore(labels)).length === 0;

/** One renamed thing, in every form the interface needs. */
export type Term = {
  /** "Contact" — titles, buttons, column headers. */
  one: string;
  /** "Contacts" */
  many: string;
  /** "contact" — inside a sentence. */
  oneLower: string;
  /** "contacts" */
  manyLower: string;
  /** "a contact" / "an enquiry" */
  aOne: string;
};

export type Words = Record<LabelEntity, Term>;

/**
 * Lower-case for use inside a sentence, but keep acronyms and brand-like words:
 * "Client" → "client", "Travel booking" → "travel booking", "VIP" → "VIP", "eBay seller" → "eBay seller".
 */
export function lowerWord(text: string): string {
  return text
    .split(" ")
    .map((part) => (/^\p{Lu}[^\p{Lu}]*$/u.test(part) ? part.charAt(0).toLocaleLowerCase() + part.slice(1) : part))
    .join(" ");
}

/** "a" or "an", by the first letter (good enough for everyday words; "an hour" / "a user" are rare edge cases). */
export const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

export const termFrom = ({ one, many }: LabelPair): Term => {
  const oneLower = lowerWord(one);
  return { one, many, oneLower, manyLower: lowerWord(many), aOne: `${article(oneLower)} ${oneLower}` };
};

export const wordsFrom = (labels: Labels): Words => ({
  contact: termFrom(labels.contact),
  company: termFrom(labels.company),
  deal: termFrom(labels.deal),
});

export const DEFAULT_WORDS: Words = wordsFrom(DEFAULT_LABELS);

/** "Contact" → "Client" at the start of a capitalised phrase: "Client name". */
export const capitalise = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** 1 contact / 3 contacts */
export const countOf = (n: number, term: Term) => `${n.toLocaleString()} ${n === 1 ? term.oneLower : term.manyLower}`;

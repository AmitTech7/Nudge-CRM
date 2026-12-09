/**
 * Message templates: placeholders, filling them in, and the WhatsApp / email links.
 * Pure functions (no I/O) — used by the browser and the server alike.
 */

import { DEFAULT_WORDS, type Words } from "@/lib/labels";

export const placeholders = [
  { key: "first_name", label: "First name" },
  { key: "full_name", label: "Full name" },
  { key: "company", label: "Company" },
  { key: "deal", label: "Deal" },
  { key: "deal_value", label: "Deal value" },
  { key: "balance_due", label: "Balance due" },
  { key: "next_visit", label: "Next visit" },
  { key: "my_name", label: "Your name" },
  { key: "business_name", label: "Business name" },
] as const;

export type PlaceholderKey = (typeof placeholders)[number]["key"];
export type PlaceholderValues = Partial<Record<PlaceholderKey, string>>;

const known = new Set<string>(placeholders.map((p) => p.key));
const PATTERN = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Chip labels named with the workspace's words ("Account", "Trip value"); the {{keys}} never change. */
export function placeholdersFor(w: Words = DEFAULT_WORDS): { key: PlaceholderKey; label: string }[] {
  const renamed: Partial<Record<PlaceholderKey, string>> = {
    company: w.company.one,
    deal: w.deal.one,
    deal_value: `${w.deal.one} value`,
  };
  return placeholders.map((p) => ({ key: p.key, label: renamed[p.key] ?? p.label }));
}

export const placeholderLabel = (key: string, w: Words = DEFAULT_WORDS) =>
  placeholdersFor(w).find((p) => p.key === key)?.label ?? key;

/**
 * "Hi {{first_name}}" + { first_name: "Siya" } → "Hi Siya".
 * Known placeholders without a value become "" and are reported in `missing`; unknown ones stay as typed.
 */
export function fillTemplate(text: string, values: PlaceholderValues): { text: string; missing: PlaceholderKey[] } {
  const missing = new Set<PlaceholderKey>();
  const filled = text.replace(PATTERN, (whole, key: string) => {
    if (!known.has(key)) return whole;
    const value = values[key as PlaceholderKey]?.trim();
    if (value) return value;
    missing.add(key as PlaceholderKey);
    return "";
  });
  return { text: filled, missing: [...missing] };
}

/** Placeholders a template uses that Nudge doesn't know (likely typos), for the template form. */
export function unknownPlaceholders(text: string): string[] {
  return [...new Set([...text.matchAll(PATTERN)].map((m) => m[1]).filter((k) => !known.has(k)))];
}

/**
 * A phone number as WhatsApp wants it (digits with country code), or null if it can't be worked out.
 *   "+91 98765 43210" / "0091…" → used as is
 *   "098765 43210" + "91"       → "919876543210" (local: leading 0 dropped, default code added)
 *   longer than 10 digits        → assumed to already include the country code
 */
export function whatsappNumber(phone: string | null | undefined, countryCode: string | null | undefined): string | null {
  const raw = phone?.trim() ?? "";
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  let number: string;
  if (raw.startsWith("+")) number = digits;
  else if (digits.startsWith("00")) number = digits.slice(2);
  else {
    const local = digits.replace(/^0+/, "");
    if (local.length > 10) number = local;
    else if (countryCode) number = `${countryCode}${local}`;
    else return null;
  }
  return number.length >= 8 && number.length <= 15 ? number : null;
}

export const whatsappLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

export const mailtoLink = (email: string, subject: string, body: string) => {
  const params = [subject ? `subject=${encodeURIComponent(subject)}` : "", `body=${encodeURIComponent(body.replace(/\r?\n/g, "\r\n"))}`]
    .filter(Boolean)
    .join("&");
  return `mailto:${encodeURIComponent(email.trim()).replace(/%40/g, "@")}?${params}`;
};

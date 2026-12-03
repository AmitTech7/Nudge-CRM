import { z } from "zod";

/** Workspace currencies offered in Settings (ISO 4217). The database only checks the 3-letter shape. */
export const currencies = [
  { code: "USD", label: "US dollar" },
  { code: "EUR", label: "Euro" },
  { code: "GBP", label: "British pound" },
  { code: "INR", label: "Indian rupee" },
  { code: "AED", label: "UAE dirham" },
  { code: "SAR", label: "Saudi riyal" },
  { code: "AUD", label: "Australian dollar" },
  { code: "CAD", label: "Canadian dollar" },
  { code: "NZD", label: "New Zealand dollar" },
  { code: "SGD", label: "Singapore dollar" },
  { code: "MYR", label: "Malaysian ringgit" },
  { code: "ZAR", label: "South African rand" },
  { code: "NGN", label: "Nigerian naira" },
  { code: "KES", label: "Kenyan shilling" },
  { code: "PKR", label: "Pakistani rupee" },
  { code: "BDT", label: "Bangladeshi taka" },
  { code: "JPY", label: "Japanese yen" },
  { code: "CHF", label: "Swiss franc" },
] as const;

export type CurrencyCode = (typeof currencies)[number]["code"];

export const DEFAULT_CURRENCY: CurrencyCode = "USD";

const codes = currencies.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];

export const currencySchema = z.object({
  currency: z.enum(codes, { error: "Choose a currency" }),
});

export const currencyOptions = currencies.map((c) => ({ value: c.code, label: `${c.code} — ${c.label}` }));

/**
 * A fixed locale per currency (not the browser's), so server and client render the same text.
 * INR uses Indian digit grouping (12,50,000).
 */
const localeFor = (code: string) => (code === "INR" ? "en-IN" : "en-US");

/** "$12,500" — whole amounts drop the decimals; invalid codes fall back to the default. */
export function formatMoney(value: number | null | undefined, currency: string, opts?: { compact?: boolean }) {
  const amount = value ?? 0;
  const make = (code: string) =>
    new Intl.NumberFormat(localeFor(code), {
      style: "currency",
      currency: code,
      notation: opts?.compact ? "compact" : "standard",
      maximumFractionDigits: opts?.compact ? 1 : Number.isInteger(amount) ? 0 : 2,
      minimumFractionDigits: 0,
    });
  try {
    return make(currency).format(amount);
  } catch {
    return make(DEFAULT_CURRENCY).format(amount);
  }
}

import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { optionalText } from "@/lib/validation";

export const quoteStatuses = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
] as const;

export type QuoteStatus = (typeof quoteStatuses)[number]["value"];
/** What a quote shows as: its status, or "expired" for a sent quote past its valid-until date. */
export type QuoteDisplayStatus = QuoteStatus | "expired";

export const quoteStatusSchema = z.enum(quoteStatuses.map((s) => s.value) as [QuoteStatus, ...QuoteStatus[]]);

export const toQuoteStatus = (v: string): QuoteStatus => (quoteStatusSchema.safeParse(v).success ? (v as QuoteStatus) : "draft");

export const displayStatus = (q: { status: QuoteStatus; valid_until: string | null }, today: string): QuoteDisplayStatus =>
  q.status === "sent" && q.valid_until && q.valid_until < today ? "expired" : q.status;

export const displayStatusLabel = (s: QuoteDisplayStatus) =>
  s === "expired" ? "Expired" : (quoteStatuses.find((x) => x.value === s)?.label ?? s);

/** 7 → "Q-0007". */
export const quoteNumber = (n: number) => `Q-${String(n).padStart(4, "0")}`;

// ── Form ─────────────────────────────────────────────────────

const amountText = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v.replace(/,/g, "")), { error: message });

const percentText = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100), { error: "0 to 100" });

export const quoteItemSchema = z.object({
  description: z.string().trim().min(1, { error: "Describe the item" }).max(500, { error: "Keep it under 500 characters" }),
  quantity: z
    .string()
    .trim()
    .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(v.replace(/,/g, "")) && Number(v.replace(/,/g, "")) > 0, { error: "More than 0" }),
  unitPrice: amountText("Enter a price"),
  discountPercent: percentText,
});

export const quoteSchema = z.object({
  title: z.string().trim().min(1, { error: "Give the quote a name" }).max(160, { error: "Keep it under 160 characters" }),
  /** "" or YYYY-MM-DD. */
  validUntil: z.string().refine((v) => v === "" || isIsoDate(v), { error: "Enter a valid date" }),
  taxPercent: percentText,
  notes: optionalText(2000),
  items: z.array(quoteItemSchema).min(1, { error: "Add at least one line" }).max(100, { error: "Use at most 100 lines" }),
});

export type QuoteItemInput = z.infer<typeof quoteItemSchema>;
export type QuoteInput = z.infer<typeof quoteSchema>;

export const emptyQuoteItem = (): QuoteItemInput => ({ description: "", quantity: "1", unitPrice: "", discountPercent: "" });

export const emptyQuote = (title = ""): QuoteInput => ({
  title,
  validUntil: "",
  taxPercent: "",
  notes: "",
  items: [emptyQuoteItem()],
});

// ── Totals (same rounding as the database; the database has the final say) ──

const num = (v: string) => {
  const n = Number(v.replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const lineAmount = (i: Pick<QuoteItemInput, "quantity" | "unitPrice" | "discountPercent">) =>
  round2(num(i.quantity) * num(i.unitPrice) * (1 - Math.min(num(i.discountPercent), 100) / 100));

export function quoteTotals(items: QuoteItemInput[], taxPercent: string) {
  const subtotal = round2(items.reduce((s, i) => s + round2(num(i.quantity) * num(i.unitPrice)), 0));
  const net = round2(items.reduce((s, i) => s + lineAmount(i), 0));
  const tax = round2((net * Math.min(num(taxPercent), 100)) / 100);
  return { subtotal, discount: round2(subtotal - net), tax, total: round2(net + tax) };
}

/** Form text → numbers for the database. */
export const toNumber = num;

// ── /quotes list ─────────────────────────────────────────────

export const quoteTabs = [{ value: "all", label: "All" }, ...quoteStatuses] as const;
export type QuoteTab = (typeof quoteTabs)[number]["value"];

export function parseQuoteTab(v: string | string[] | undefined): QuoteTab {
  const s = Array.isArray(v) ? v[0] : v;
  return quoteTabs.some((t) => t.value === s) ? (s as QuoteTab) : "all";
}

import type { QuoteRow } from "./queries";
import type { QuoteInput } from "./schemas";

const text = (n: number) => String(Number(n));
const optional = (n: number) => (Number(n) ? text(n) : "");

/** A loaded quote → the values its edit form starts with. */
export function quoteToInput(q: Pick<QuoteRow, "title" | "valid_until" | "tax_percent" | "notes" | "items">): QuoteInput {
  return {
    title: q.title,
    validUntil: q.valid_until ?? "",
    taxPercent: optional(q.tax_percent),
    notes: q.notes ?? "",
    items: q.items.map((i) => ({
      description: i.description,
      quantity: text(i.quantity),
      unitPrice: text(i.unit_price),
      discountPercent: optional(i.discount_percent),
    })),
  };
}

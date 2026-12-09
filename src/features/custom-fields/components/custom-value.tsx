import { ExternalLink } from "lucide-react";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/currencies";
import type { Json } from "@/types/database";
import { storedValue, type CustomField } from "../schemas";

/** "https://www.example.com/a/b" → "example.com/a/b" for display. */
const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

/**
 * One custom value, formatted for its type. Renders nothing when the record has no value.
 * Works in server and client components (no hooks).
 */
export function CustomValue({
  field,
  data,
  currency,
  compact = false,
}: {
  field: CustomField;
  data: Json | undefined;
  currency: string;
  /** Lists and cards: one line, no line breaks. */
  compact?: boolean;
}) {
  const v = storedValue(field, data);
  if (v === null) return null;

  switch (field.type) {
    case "checkbox":
      return <>{v ? "Yes" : "No"}</>;
    case "money":
      return <span className="tabular-nums">{formatMoney(Number(v), currency)}</span>;
    case "number":
      return <span className="tabular-nums">{Number(v).toLocaleString()}</span>;
    case "date":
      return <>{formatDay(String(v), { short: compact })}</>;
    case "multi_select":
      return <>{Array.isArray(v) ? v.join(", ") : String(v)}</>;
    case "url": {
      const href = String(v);
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex max-w-full items-center gap-1 text-primary hover:underline"
        >
          <span className="truncate">{shortUrl(href)}</span>
          <ExternalLink className="size-3 shrink-0" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      );
    }
    case "long_text":
      return compact ? <span className="line-clamp-1">{String(v)}</span> : <span className="whitespace-pre-line">{String(v)}</span>;
    default:
      return <>{String(v)}</>;
  }
}

/** "More details" on a detail page: every custom field that has a value, as label + value. */
export function CustomFieldValues({ fields, data, currency }: { fields: CustomField[]; data: Json | undefined; currency: string }) {
  const filled = fields.filter((f) => storedValue(f, data) !== null);
  if (fields.length === 0) return null;
  return (
    <section aria-labelledby="more-details" className="grid gap-3 border-t pt-4">
      <h3 id="more-details" className="text-sm font-medium">
        More details
      </h3>
      {filled.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing filled in yet. Use Edit to add these details.</p>
      ) : (
        <dl className="grid gap-3 text-sm">
          {filled.map((f) => (
            <div key={f.id} className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className="min-w-0 wrap-break-word">
                <CustomValue field={f} data={data} currency={currency} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

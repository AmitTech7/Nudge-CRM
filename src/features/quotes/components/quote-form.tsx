"use client";

import { useFieldArray, useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Field, RequiredLegend, RequiredMark } from "@/components/shared/field";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/currencies";
import { formBehavior } from "@/lib/forms";
import { saveQuote } from "../actions";
import { emptyQuoteItem, lineAmount, quoteSchema, quoteTotals, type QuoteInput } from "../schemas";

/** Create or edit a quote: details, line items (add / remove) and totals that update as you type. */
export function QuoteForm({
  dealId,
  quoteId,
  defaultValues,
  currency,
  onDone,
}: {
  dealId: string;
  quoteId?: string;
  defaultValues: QuoteInput;
  currency: string;
  onDone: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<QuoteInput>({ resolver: zodResolver(quoteSchema), ...formBehavior, defaultValues });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const [items, taxPercent] = useWatch({ control, name: ["items", "taxPercent"] });
  const totals = quoteTotals(items, taxPercent);
  const money = (n: number) => formatMoney(n, currency);

  const run = useRegionAction();
  const onSubmit = async (values: QuoteInput) => {
    const result = await run(async () => (quoteId ? await saveQuote(dealId, values, quoteId) : await saveQuote(dealId, values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof QuoteInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: string, has: boolean) => (has ? `${name}-error` : undefined);
  const itemError = (i: number) => (errors.items?.[i] ?? {}) as FieldErrors<QuoteInput["items"][number]>;
  const listError = errors.items?.message ?? errors.items?.root?.message;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
      <RequiredLegend />
      <Field id="title" label="Quote for" required error={errors.title?.message}>
        <Input
          id="title"
          className="h-10"
          placeholder="Modular kitchen and wardrobes"
          autoComplete="off"
          aria-invalid={!!errors.title}
          aria-describedby={err("title", !!errors.title)}
          {...register("title")}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="validUntil" label="Valid until" error={errors.validUntil?.message}>
          <Input id="validUntil" type="date" className="h-10" aria-invalid={!!errors.validUntil} aria-describedby={err("validUntil", !!errors.validUntil)} {...register("validUntil")} />
        </Field>
        <Field id="taxPercent" label="Tax %" error={errors.taxPercent?.message}>
          <Input
            id="taxPercent"
            inputMode="decimal"
            className="h-10"
            placeholder="0"
            aria-invalid={!!errors.taxPercent}
            aria-describedby={err("taxPercent", !!errors.taxPercent)}
            {...register("taxPercent")}
          />
        </Field>
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">
          Items
          <RequiredMark />
        </legend>
        <ol className="grid gap-3">
          {fields.map((f, i) => {
            const e = itemError(i);
            const id = (name: string) => `items-${i}-${name}`;
            const item = items[i];
            return (
              <li key={f.id} className="grid gap-3 rounded-lg border bg-muted/20 p-3">
                <div className="flex items-start gap-2">
                  <div className="grid flex-1 gap-1.5">
                    <label htmlFor={id("description")} className="sr-only">
                      Item {i + 1} description
                    </label>
                    <Input
                      id={id("description")}
                      className="h-10"
                      placeholder={i === 0 ? "e.g. 3-door wardrobe, laminate finish" : "Item"}
                      autoComplete="off"
                      aria-invalid={!!e.description}
                      aria-describedby={err(id("description"), !!e.description)}
                      {...register(`items.${i}.description`)}
                    />
                    {e.description ? (
                      <p id={`${id("description")}-error`} role="alert" className="text-xs text-destructive">
                        {e.description.message}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remove item ${i + 1}`}
                    title="Remove"
                    disabled={fields.length === 1}
                    onClick={() => remove(i)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <NumberCell id={id("quantity")} label="Qty" error={e.quantity?.message} {...register(`items.${i}.quantity`)} />
                  <NumberCell id={id("unitPrice")} label="Unit price" placeholder="0" error={e.unitPrice?.message} {...register(`items.${i}.unitPrice`)} />
                  <NumberCell id={id("discountPercent")} label="Discount %" placeholder="0" error={e.discountPercent?.message} {...register(`items.${i}.discountPercent`)} />
                  <div className="grid content-start gap-1.5">
                    <span className="text-xs text-muted-foreground">Amount</span>
                    <span className="flex h-9 items-center justify-end font-medium tabular-nums">{item ? money(lineAmount(item)) : "—"}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        {listError ? (
          <p role="alert" className="text-xs text-destructive">
            {listError}
          </p>
        ) : null}
        <Button type="button" variant="outline" className="justify-self-start" disabled={fields.length >= 100} onClick={() => append(emptyQuoteItem())}>
          <Plus aria-hidden /> Add item
        </Button>
      </fieldset>

      <dl className="grid gap-1.5 rounded-lg border bg-card p-4 text-sm" aria-live="polite">
        <TotalRow label="Subtotal" value={money(totals.subtotal)} />
        {totals.discount ? <TotalRow label="Discount" value={`− ${money(totals.discount)}`} /> : null}
        {totals.tax ? <TotalRow label={`Tax (${taxPercent}%)`} value={money(totals.tax)} /> : null}
        <div className="mt-1 flex items-center justify-between border-t pt-2 text-base font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{money(totals.total)}</dd>
        </div>
      </dl>

      <Field id="notes" label="Notes for the client" error={errors.notes?.message}>
        <Textarea
          id="notes"
          rows={3}
          placeholder="Payment terms, what's included, delivery time…"
          aria-invalid={!!errors.notes}
          aria-describedby={err("notes", !!errors.notes)}
          {...register("notes")}
        />
      </Field>

      <SubmitButton pending={isSubmitting}>{quoteId ? "Save changes" : "Create quote"}</SubmitButton>
    </form>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-muted-foreground">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/** A small labelled numeric input inside an item row. */
function NumberCell({
  id,
  label,
  error,
  ...input
}: { id: string; label: string; error?: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <Input
        id={id}
        inputMode="decimal"
        className="text-right tabular-nums"
        autoComplete="off"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

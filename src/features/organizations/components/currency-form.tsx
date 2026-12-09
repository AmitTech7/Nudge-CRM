"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";

import { Field } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { currencyOptions, currencySchema, formatMoney, type CurrencyCode } from "@/lib/currencies";
import { formBehavior } from "@/lib/forms";
import { useWords } from "@/components/shared/words-provider";
import { updateCurrencyAction } from "../actions";

type CurrencyInput = z.infer<typeof currencySchema>;

export function CurrencyForm({ defaultValue }: { defaultValue: CurrencyCode }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CurrencyInput>({
    resolver: zodResolver(currencySchema),
    ...formBehavior,
    defaultValues: { currency: defaultValue },
  });

  const w = useWords();
  const selected = useWatch({ control, name: "currency" });

  const onSubmit = async (values: CurrencyInput) => {
    const result = await updateCurrencyAction(values);
    const msg = result.fieldErrors?.currency?.[0];
    if (msg) setError("currency", { message: msg });
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid max-w-sm gap-4">
      <Field id="currency" label="Currency" required error={errors.currency?.message}>
        <Controller
          control={control}
          name="currency"
          render={({ field }) => (
            <OptionSelect
              id="currency"
              value={field.value}
              onChange={(v) => field.onChange((v ?? defaultValue) as CurrencyCode)}
              onBlur={field.onBlur}
              options={currencyOptions}
              placeholder="Choose a currency"
              invalid={!!errors.currency}
              describedBy="currency-example"
            />
          )}
        />
        <p id="currency-example" className="text-xs text-muted-foreground">
          {w.deal.one} values will look like {formatMoney(12500, selected)}.
        </p>
      </Field>
      <SubmitButton pending={isSubmitting} className="w-fit px-6">Save currency</SubmitButton>
    </form>
  );
}

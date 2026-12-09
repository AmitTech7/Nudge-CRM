"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { createPayment, updatePayment } from "../actions";
import { paymentMethods, paymentSchema, type PaymentInput, type PaymentMethod } from "../schemas";

/** Record (or fix) money received on a deal. */
export function PaymentForm({
  dealId,
  paymentId,
  defaultValues,
  currency,
  onDone,
}: {
  dealId: string;
  paymentId?: string;
  defaultValues: PaymentInput;
  currency: string;
  onDone: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PaymentInput>({ resolver: zodResolver(paymentSchema), ...formBehavior, defaultValues });

  const run = useRegionAction();
  const onSubmit = async (values: PaymentInput) => {
    const result = await run(async () => (paymentId ? await updatePayment(paymentId, values) : await createPayment(dealId, values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof PaymentInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof PaymentInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="amount" label={`Amount (${currency})`} required error={errors.amount?.message}>
          <Input
            id="amount"
            inputMode="decimal"
            className="h-10 tabular-nums"
            placeholder="25000"
            autoComplete="off"
            aria-invalid={!!errors.amount}
            aria-describedby={err("amount")}
            {...register("amount")}
          />
        </Field>
        <Field id="paidOn" label="Received on" required error={errors.paidOn?.message}>
          <Input id="paidOn" type="date" className="h-10" aria-invalid={!!errors.paidOn} aria-describedby={err("paidOn")} {...register("paidOn")} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="method" label="Paid by" required error={errors.method?.message}>
          <Controller
            control={control}
            name="method"
            render={({ field }) => (
              <OptionSelect
                id="method"
                value={field.value}
                onChange={(v) => field.onChange((v ?? "bank_transfer") as PaymentMethod)}
                onBlur={field.onBlur}
                options={paymentMethods.map((m) => ({ value: m.value, label: m.label }))}
                placeholder="How was it paid?"
                invalid={!!errors.method}
                describedBy={err("method")}
              />
            )}
          />
        </Field>
        <Field id="reference" label="Reference" error={errors.reference?.message}>
          <Input
            id="reference"
            className="h-10"
            placeholder="UTR, cheque or receipt no."
            autoComplete="off"
            aria-invalid={!!errors.reference}
            aria-describedby={err("reference")}
            {...register("reference")}
          />
        </Field>
      </div>
      <Field id="note" label="Note" error={errors.note?.message}>
        <Textarea id="note" rows={2} placeholder="Token amount, 2nd instalment…" aria-invalid={!!errors.note} aria-describedby={err("note")} {...register("note")} />
      </Field>
      <SubmitButton pending={isSubmitting}>{paymentId ? "Save changes" : "Record payment"}</SubmitButton>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useWords } from "@/components/shared/words-provider";
import { CalendarClock } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import { Field } from "@/components/shared/field";
import { FormSheet } from "@/components/shared/form-sheet";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/currencies";
import { formBehavior } from "@/lib/forms";
import type { Permissions } from "@/lib/permissions";
import { deletePayment, setBalanceDueDate } from "../actions";
import type { PaymentRow } from "../queries";
import { balanceDueSchema, emptyPayment, type BalanceDueInput } from "../schemas";
import { paymentToInput } from "../to-input";
import { PaymentForm } from "./payment-form";

/** "+ Record payment", pre-filled with today and (when known) the balance. */
export function AddPaymentButton({
  dealId,
  currency,
  today,
  balance,
  label = "Record payment",
  variant = "default",
}: {
  dealId: string;
  currency: string;
  today: string;
  balance: number | null;
  label?: string;
  variant?: "default" | "outline";
}) {
  const w = useWords();
  return (
    <CreateButton
      label={label}
      variant={variant}
      title="Record a payment"
      description={`Money you've received for this ${w.deal.oneLower}. Nudge only keeps track: no money moves.`}
      renderForm={(close) => (
        <PaymentForm dealId={dealId} currency={currency} defaultValues={emptyPayment(today, balance ? String(balance) : "")} onDone={close} />
      )}
    />
  );
}

export function PaymentActions({
  payment,
  dealId,
  currency,
  permissions,
}: {
  payment: PaymentRow;
  dealId: string;
  currency: string;
  permissions: Permissions;
}) {
  const w = useWords();
  const name = `payment of ${formatMoney(payment.amount, currency)}`;
  return (
    <EntityActions
      name={name}
      editTitle="Edit payment"
      renderEditForm={(close) => (
        <PaymentForm dealId={dealId} paymentId={payment.id} currency={currency} defaultValues={paymentToInput(payment)} onDone={close} />
      )}
      onDelete={() => deletePayment(payment.id)}
      deleteDescription={`It will be taken off the ${w.deal.oneLower}'s balance and its timeline.`}
      permissions={permissions}
    />
  );
}

/** "Set due date" / "Change" for the deal's balance-due date. */
export function BalanceDueButton({ dealId, dueOn }: { dealId: string; dueOn: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setOpen(true)}>
        <CalendarClock aria-hidden /> {dueOn ? "Change" : "Set due date"}
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title="Balance due by" description="When the client should have paid in full. Past this date an unpaid balance shows as overdue.">
        {open ? <BalanceDueForm dealId={dealId} dueOn={dueOn} onDone={() => setOpen(false)} /> : null}
      </FormSheet>
    </>
  );
}

function BalanceDueForm({ dealId, dueOn, onDone }: { dealId: string; dueOn: string | null; onDone: () => void }) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BalanceDueInput>({ resolver: zodResolver(balanceDueSchema), ...formBehavior, defaultValues: { dueOn: dueOn ?? "" } });
  const run = useRegionAction();
  const save = async (values: BalanceDueInput) => {
    const result = await run(() => setBalanceDueDate(dealId, values));
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  return (
    <form onSubmit={handleSubmit(save)} noValidate className="grid gap-4">
      <Field id="dueOn" label="Due by" error={errors.dueOn?.message}>
        <Input id="dueOn" type="date" className="h-10" aria-invalid={!!errors.dueOn} aria-describedby={errors.dueOn ? "dueOn-error" : undefined} {...register("dueOn")} />
      </Field>
      <SubmitButton pending={isSubmitting}>Save</SubmitButton>
      {dueOn ? (
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          onClick={() => {
            setValue("dueOn", "");
            void handleSubmit(save)();
          }}
        >
          Remove due date
        </Button>
      ) : null}
    </form>
  );
}

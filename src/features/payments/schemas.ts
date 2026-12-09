import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { optionalText } from "@/lib/validation";

export const paymentMethods = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
] as const;

export type PaymentMethod = (typeof paymentMethods)[number]["value"];

const methodValues = paymentMethods.map((m) => m.value) as [PaymentMethod, ...PaymentMethod[]];

export const toPaymentMethod = (v: string): PaymentMethod =>
  (methodValues as readonly string[]).includes(v) ? (v as PaymentMethod) : "other";

export const paymentMethodLabel = (v: string) => paymentMethods.find((m) => m.value === v)?.label ?? "Other";

export const paymentSchema = z.object({
  /** Kept as text in the form. Stored as numeric(14,2), more than 0. */
  amount: z
    .string()
    .trim()
    .refine((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v.replace(/,/g, "")) && Number(v.replace(/,/g, "")) > 0, {
      error: "Enter an amount like 25000 or 25000.50",
    }),
  paidOn: z.string().refine(isIsoDate, { error: "Enter a valid date" }),
  method: z.enum(methodValues, { error: "Choose how it was paid" }),
  reference: optionalText(120),
  note: optionalText(1000),
});

export type PaymentInput = z.infer<typeof paymentSchema>;

export const emptyPayment = (today: string, amount = ""): PaymentInput => ({
  amount,
  paidOn: today,
  method: "bank_transfer",
  reference: "",
  note: "",
});

export const balanceDueSchema = z.object({
  /** "" clears it. */
  dueOn: z.string().refine((v) => v === "" || isIsoDate(v), { error: "Enter a valid date" }),
});

export type BalanceDueInput = z.infer<typeof balanceDueSchema>;

export type PaymentStatus = "unpaid" | "partly_paid" | "paid";

/**
 * Where a deal's money stands. `owed` is the accepted quote's total, or the deal value when no quote
 * is accepted (null when neither is set).
 */
export function paymentSummary({ owed, paid, dueOn, today }: { owed: number | null; paid: number; dueOn: string | null; today: string }) {
  const balance = owed == null ? null : Math.max(0, Math.round((owed - paid) * 100) / 100);
  const status: PaymentStatus = owed != null && owed > 0 && paid >= owed ? "paid" : paid > 0 ? "partly_paid" : "unpaid";
  const overdue = Boolean(dueOn && dueOn < today && status !== "paid" && (balance ?? 0) > 0);
  return { balance, status, overdue };
}

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  partly_paid: "Partly paid",
  paid: "Paid",
};

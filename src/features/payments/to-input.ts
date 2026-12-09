import type { PaymentRow } from "./queries";
import type { PaymentInput } from "./schemas";

/** A loaded payment → the values its edit form starts with. */
export function paymentToInput(p: PaymentRow): PaymentInput {
  return {
    amount: String(Number(p.amount)),
    paidOn: p.paid_on,
    method: p.method,
    reference: p.reference ?? "",
    note: p.note ?? "",
  };
}

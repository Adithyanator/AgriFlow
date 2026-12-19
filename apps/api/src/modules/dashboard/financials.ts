import type { Prisma } from "@prisma/client";
import { invoiceTotals, Money, lineAmount } from "../finance/invoice-math.js";
export const postedAllocations = {
  where: { payment: { status: "POSTED" } },
  select: { amount: true, payment: { select: { farmerId: true } } },
} satisfies Prisma.PaymentAllocationFindManyArgs;
type Bill = Prisma.InvoiceGetPayload<{
  include: {
    invoiceLine_invoice: true;
    paymentAllocation_invoice: typeof postedAllocations;
  };
}>;
export function dashboardBill(b: Bill) {
  const totals = invoiceTotals(
    b.invoiceLine_invoice,
    b.taxPercent,
    b.paymentAllocation_invoice.filter(
      (a) => a.payment.farmerId === b.farmerId,
    ),
  );
  const damage = b.invoiceLine_invoice
    .filter(
      (l) =>
        !l.jobId && !l.rentalId && l.description === "Damage beyond deposit",
    )
    .reduce((s, l) => s.plus(lineAmount(l)), new Money(0));
  return { ...totals, earned: totals.subtotal.minus(damage) };
}

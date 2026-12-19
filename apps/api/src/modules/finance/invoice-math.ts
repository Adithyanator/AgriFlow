import { Prisma } from "@prisma/client";
import { HttpError } from "../../utils/http.js";

// Leave room for the product of two Decimal(16, n) fields and invoice-level tax.
export const Money = Prisma.Decimal.clone({
  precision: 50,
  rounding: Prisma.Decimal.ROUND_HALF_UP,
});
type Decimal = Prisma.Decimal;
type Line = { quantity: Decimal; unitPrice: Decimal };
export const lineAmount = ({ quantity, unitPrice }: Line) =>
  new Money(quantity).times(unitPrice);

export function invoiceTotals(
  lines: Line[],
  taxPercent: Decimal,
  posted: { amount: Decimal }[],
) {
  const exact = lines.reduce(
    (sum, line) => sum.plus(lineAmount(line)),
    new Money(0),
  );
  const subtotal = exact.toDecimalPlaces(2);
  // The shared dashboard rounds after summing. Reconcile the printed two-decimal lines.
  const roundedLines = lines.reduce(
    (sum, line) => sum.plus(lineAmount(line).toDecimalPlaces(2)),
    new Money(0),
  );
  const total = exact
    .times(new Money(taxPercent).div(100).plus(1))
    .toDecimalPlaces(2);
  const collected = posted.reduce((sum, p) => sum.plus(p.amount), new Money(0));
  return {
    subtotal,
    rounding: subtotal.minus(roundedLines),
    tax: total.minus(subtotal),
    total,
    collected,
    outstanding: total.minus(collected),
  };
}

export function billingPolicy(
  settings: { key: string; value: Prisma.JsonValue }[],
) {
  const options = new Map(settings.map((s) => [s.key, s.value]));
  const numeric = (
    key: string,
    fallback: string,
    pattern: RegExp,
    max: number,
  ) => {
    const value = options.has(key) ? options.get(key) : fallback;
    if (
      (typeof value !== "string" && typeof value !== "number") ||
      !pattern.test(String(value)) ||
      new Money(String(value)).gt(max)
    )
      throw new HttpError(
        409,
        "INVALID_BILLING_POLICY",
        "Review the invoice settings before issuing a bill.",
      );
    return String(value);
  };
  return {
    taxPercent: new Money(
      numeric("tax.machineHirePercent", "0", /^\d{1,3}(?:\.\d{1,4})?$/, 100),
    ),
    dueDays: Number(numeric("finance.invoiceDueDays", "14", /^\d{1,4}$/, 3650)),
  };
}

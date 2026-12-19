import { expect, it } from "vitest";
import { paymentInput } from "./finance.validation.js";
const invoiceId = "00000000-0000-4000-8000-000000000001";
const payload = {
  idempotencyKey: "receipt-test",
  farmerId: invoiceId,
  amount: "1.00",
  method: "CASH",
  allocations: [{ invoiceId, amount: "1.00" }],
};
it.each(["0", "0.00", "-1", "1.001", "1e3", "NaN", "100000000000000"])(
  "rejects invalid receipt amount %s",
  (amount) => {
    expect(paymentInput.safeParse({ ...payload, amount }).success).toBe(false);
    expect(
      paymentInput.safeParse({
        ...payload,
        allocations: [{ invoiceId, amount }],
      }).success,
    ).toBe(false);
  },
);
it("requires unique allocations and an external UPI reference", () => {
  expect(
    paymentInput.safeParse({
      ...payload,
      allocations: [...payload.allocations, ...payload.allocations],
    }).success,
  ).toBe(false);
  expect(paymentInput.safeParse({ ...payload, method: "UPI" }).success).toBe(
    false,
  );
  expect(
    paymentInput.safeParse({
      ...payload,
      method: "UPI",
      reference: "external-123",
    }).success,
  ).toBe(true);
});

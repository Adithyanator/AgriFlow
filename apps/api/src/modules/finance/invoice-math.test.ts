import { describe, it, expect } from "vitest";
import {
  Money,
  invoiceTotals,
  billingPolicy,
  lineAmount,
} from "./invoice-math.js";
import { invoiceFilters } from "./finance.validation.js";

const line = (quantity: string, unitPrice: string) => ({
  quantity: new Money(quantity),
  unitPrice: new Money(unitPrice),
});
describe("Invoice arithmetic", () => {
  it("keeps full precision and rounds gross once at invoice level", () => {
    const totals = invoiceTotals(
      [line("0.5000", "0.01"), line("0.5", "0.01"), line("1.0001", "100.00")],
      new Money("5.5"),
      [{ amount: new Money("3.66") }],
    );
    expect(totals.subtotal.toFixed(2)).toBe("100.02");
    expect(totals.total.toFixed(2)).toBe("105.52");
    expect(totals.rounding.toFixed(2)).toBe("-0.01");
    expect(totals.tax.toFixed(2)).toBe("5.50");
    expect(totals.outstanding.toFixed(2)).toBe("101.86");
    expect(lineAmount(line("0.5000", "0.01")).toFixed(2)).toBe("0.01");
    expect(
      lineAmount(line("999999999999.9999", "99999999999999.99")).toFixed(6),
    ).toBe("99999999999999980000000000.000001");
  });
  it("reads configurable tax and terms and rejects corrupt settings", () => {
    const key = "tax.machineHirePercent";
    const result = billingPolicy([
      { key, value: "7.1250" },
      { key: "finance.invoiceDueDays", value: 20 },
    ]);
    expect(result.taxPercent.toFixed()).toBe("7.125");
    expect(result.dueDays).toBe(20);
    for (const value of [-1, 101, null, "free", true, {}])
      expect(() => billingPolicy([{ key, value }])).toThrow();
    expect(() =>
      billingPolicy([{ key: "finance.invoiceDueDays", value: 1.5 }]),
    ).toThrow();
  });
  it("rejects invalid filters and account overrides", () => {
    for (const invalid of [
      { from: "2026-02-29" },
      { from: "2026-04-02", to: "2026-04-01" },
      { farmerId: "x" },
      { status: "LATE" },
      { limit: 101 },
    ]) {
      expect(invoiceFilters.safeParse(invalid).success).toBe(false);
    }
  });
});

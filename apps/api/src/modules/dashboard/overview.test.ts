import { expect, it } from "vitest";
import { period, range } from "./overview.js";
it("uses inclusive India dates", () => {
  const d = range({ from: "2026-07-01", to: "2026-07-07" });
  expect(d.gte.toISOString()).toBe("2026-06-30T18:30:00.000Z");
  expect(+d.lt - +d.gte).toBe(168 * 3600000);
});
it("rejects reversed periods", () =>
  expect(
    period.safeParse({ from: "2026-08-01", to: "2026-07-01" }).success,
  ).toBe(false));

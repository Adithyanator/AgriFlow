import { it, expect } from "vitest";
import { csv } from "./csv";
it("escapes formulas and embedded quotes", () => {
  expect(csv([[" =SUM(A1)", 'a"b', -5]])).toBe(
    '\uFEFF"\' =SUM(A1)","a""b","-5"',
  );
});

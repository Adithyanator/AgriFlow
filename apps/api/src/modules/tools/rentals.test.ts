import { it, expect } from "vitest";
import { charges } from "./rentals.js";
const start = new Date(0),
  due = new Date(86400000),
  end = new Date(86400001);
it("rounds started days and separates damage from rental charges", () =>
  expect(charges(start, due, end, "300", "50", "1000", "250")).toEqual({
    rent: "600.00",
    fee: "50.00",
    refund: "750.00",
    extra: "0.00",
    days: 2,
    overdue: 1,
  }));
it("caps the deduction at the deposit", () =>
  expect(
    charges(start, due, due, "300", "50", "1000", "1200.01"),
  ).toMatchObject({ refund: "0.00", extra: "200.01", fee: "0.00" }));

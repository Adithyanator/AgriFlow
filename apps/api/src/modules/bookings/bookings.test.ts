import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./bookings.validation.js";
it("bookings restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "bookings"))
      .sort(),
  ).toEqual(["DISPATCHER", "FARMER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});
it("queue restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "queue"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

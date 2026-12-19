import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./farmers.validation.js";
it("farmers restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "farmers"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});
it("villages restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "villages"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

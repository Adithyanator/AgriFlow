import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./subsidies.validation.js";
it("subsidies restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "subsidies"))
      .sort(),
  ).toEqual(["OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});
it("loans restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "loans"))
      .sort(),
  ).toEqual(["OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

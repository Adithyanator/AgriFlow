import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./payroll.validation.js";
it("payroll restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "payroll"))
      .sort(),
  ).toEqual(["OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

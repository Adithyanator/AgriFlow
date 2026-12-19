import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./inventory.validation.js";
it("inventory restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "inventory"))
      .sort(),
  ).toEqual(["MECHANIC", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

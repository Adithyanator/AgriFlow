import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./maintenance.validation.js";
it("maintenance restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "maintenance"))
      .sort(),
  ).toEqual(["MECHANIC", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

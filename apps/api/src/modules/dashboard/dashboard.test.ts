import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./dashboard.validation.js";
it("dashboard restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "dashboard"))
      .sort(),
  ).toEqual(["OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

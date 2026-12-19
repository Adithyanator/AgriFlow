import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./fuel.validation.js";
it("fuel restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "fuel"))
      .sort(),
  ).toEqual(["OPERATOR", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

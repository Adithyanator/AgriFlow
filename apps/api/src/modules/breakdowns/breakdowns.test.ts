import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./breakdowns.validation.js";
it("breakdowns restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "breakdowns"))
      .sort(),
  ).toEqual(["DISPATCHER", "MECHANIC", "OPERATOR", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

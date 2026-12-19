import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./tools.validation.js";
it("tools restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "tools"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});
it("tool-rentals restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "tool-rentals"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./scheduling.validation.js";
it("schedule restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "schedule"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});
it("operators restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "operators"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

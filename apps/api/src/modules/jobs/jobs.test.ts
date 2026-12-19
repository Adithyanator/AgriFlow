import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./jobs.validation.js";
it("jobs restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "jobs"))
      .sort(),
  ).toEqual(["DISPATCHER", "OPERATOR", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

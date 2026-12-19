import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./users.validation.js";
it("users restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "users"))
      .sort(),
  ).toEqual(["OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

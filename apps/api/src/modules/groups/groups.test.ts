import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./groups.validation.js";
it("groups restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "groups"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

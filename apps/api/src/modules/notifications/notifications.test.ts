import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./notifications.validation.js";
it("notifications restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "notifications"))
      .sort(),
  ).toEqual(["DISPATCHER", "FARMER", "MECHANIC", "OPERATOR", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

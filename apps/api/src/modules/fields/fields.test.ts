import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./fields.validation.js";
it("fields restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "fields"))
      .sort(),
  ).toEqual(["DISPATCHER", "FARMER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

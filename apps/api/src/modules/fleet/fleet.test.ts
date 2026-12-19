import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./fleet.validation.js";
it("equipment restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "equipment"))
      .sort(),
  ).toEqual(["DISPATCHER", "MECHANIC", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

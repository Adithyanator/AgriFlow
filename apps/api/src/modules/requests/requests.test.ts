import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./requests.validation.js";
it("requests restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "requests"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

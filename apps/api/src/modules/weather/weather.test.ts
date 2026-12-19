import { expect, it } from "vitest";
import { can, Role } from "@agriflow/shared";
import { listSchema } from "./weather.validation.js";
it("weather restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "weather"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

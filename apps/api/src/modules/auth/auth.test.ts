import { it, expect } from "vitest";
import { loginSchema } from "./auth.validation.js";
it("rejects malformed login and role injection", () =>
  expect(
    loginSchema.safeParse({ email: "x", password: "x", role: "OWNER" }).success,
  ).toBe(false));

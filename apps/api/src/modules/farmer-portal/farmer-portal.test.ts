import { it, expect } from "vitest";
import { accountId } from "./farmer-portal.validation.js";
it("requires a linked account UUID", () =>
  expect(accountId.safeParse("me").success).toBe(false));

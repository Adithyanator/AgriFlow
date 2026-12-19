import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { assign, transition } from "./repairs.js";
it("requires a single repair cause", () => {
  const p = {
    key: randomUUID(),
    mechanicId: randomUUID(),
    breakdownId: randomUUID(),
  };
  expect(assign.safeParse(p).success).toBe(true);
  expect(assign.safeParse({ ...p, maintenanceId: randomUUID() }).success).toBe(
    false,
  );
});
it("requires inspection notes and nonnegative costs", () => {
  const p = {
    key: randomUUID(),
    taskId: randomUUID(),
    action: "verify",
    notes: "Passed inspection",
    cost: "0",
  };
  expect(transition.safeParse(p).success).toBe(true);
  expect(transition.safeParse({ ...p, cost: "-1" }).success).toBe(false);
});

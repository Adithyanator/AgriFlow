import { it, expect } from "vitest";
import { assetForm, hoursLessThan, typeForm } from "./validation";

const machine = {
  name: "Demonstration tractor",
  code: " tr-012 ",
  registration: "",
  typeId: "2895d0ba-fe57-4857-a163-a16fc15194e2",
  isAttachment: false,
  specifications: "",
  amount: "0",
  unit: "ACRE",
  engineHours: "120",
  lastServiceHours: "100",
  intervalHours: "250",
  compatibleIds: [],
};
it("normalizes codes and accepts zero pricing and non-metered attachments", () => {
  expect(assetForm.parse(machine).code).toBe("TR-012");
  expect(
    assetForm.safeParse({
      ...machine,
      isAttachment: true,
      engineHours: "",
      lastServiceHours: "",
      intervalHours: "",
    }).success,
  ).toBe(true);
  expect(typeForm.safeParse({ name: "  ", serviceId: "" }).success).toBe(false);
});
it.each([
  { amount: "-1" },
  { amount: "12.345" },
  { intervalHours: "0" },
  { engineHours: "" },
  { lastServiceHours: "120.0001" },
  { typeId: "bad" },
  { code: "a/b" },
  { unit: "DAY" },
])("rejects invalid form fields %j", (change) => {
  expect(assetForm.safeParse({ ...machine, ...change }).success).toBe(false);
});
it("compares even large meter readings without losing the last decimal", () => {
  expect(hoursLessThan("999999999999.9998", "999999999999.9999")).toBe(true);
  expect(hoursLessThan("005.1", "5.1000")).toBe(false);
});

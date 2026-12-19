import { z } from "zod";
const hours = z
  .string()
  .regex(
    /^\d{1,12}(\.\d{1,4})?$/,
    "Enter non-negative hours, up to 4 decimal places.",
  );
// Compare to the database's four decimal places without rounding near the meter limit.
export function hoursLessThan(left: string, right: string) {
  const fixed = (s: string) => {
    const [whole, fraction = ""] = s.split(".");
    return whole.padStart(12, "0") + fraction.padEnd(4, "0");
  };
  return fixed(left) < fixed(right);
}
const optionalHours = z.union([z.literal(""), hours]);
export const typeForm = z.object({
  name: z.string().trim().min(2).max(100),
  serviceId: z.union([z.literal(""), z.uuid()]),
});
export const assetForm = z
  .object({
    name: z.string().trim().min(2).max(100),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9][A-Z0-9-]{1,31}$/,
        "Use 2–32 letters, digits or hyphens.",
      ),
    typeId: z.uuid("Choose a type."),
    isAttachment: z.boolean(),
    registration: z
      .string()
      .trim()
      .toUpperCase()
      .max(40)
      .regex(/^[A-Z0-9 -]*$/, "Use letters, digits, spaces or hyphens."),
    specifications: z.string().trim().max(1000),
    amount: z
      .string()
      .regex(
        /^(?:\d{1,14}(?:\.\d{1,2})?)?$/,
        "Enter a non-negative amount with up to 2 decimal places.",
      ),
    unit: z.enum(["HOUR", "ACRE"]),
    engineHours: optionalHours,
    intervalHours: optionalHours,
    lastServiceHours: optionalHours,
    compatibleIds: z.array(z.uuid()).max(500),
  })
  .superRefine((v, ctx) => {
    if (v.isAttachment) return;
    if (!v.engineHours)
      ctx.addIssue({
        code: "custom",
        path: ["engineHours"],
        message: "Enter the current meter.",
      });
    if (v.intervalHours && Number(v.intervalHours) <= 0)
      ctx.addIssue({
        code: "custom",
        path: ["intervalHours"],
        message: "The interval must be positive.",
      });
    if (v.lastServiceHours && hoursLessThan(v.engineHours, v.lastServiceHours))
      ctx.addIssue({
        code: "custom",
        path: ["lastServiceHours"],
        message: "Last service cannot exceed the current meter.",
      });
  });

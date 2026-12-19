import { z } from "zod";
import { EquipmentStatus, id, listSchema, dateTime } from "@agriflow/shared";

export { listSchema };
const uuid = id.toLowerCase();
export const fleetQuery = listSchema.extend({
  status: z.union([z.enum(EquipmentStatus), z.literal("")]).default(""),
  typeId: uuid.optional(),
  isAttachment: z.enum(["true", "false"]).optional(),
});
export const availabilitySchema = z
  .strictObject({
    equipmentId: uuid,
    attachmentId: uuid.optional(),
    start: dateTime,
    end: dateTime,
  })
  .refine(
    (v) => Date.parse(v.start) < Date.parse(v.end),
    "The end must be after the start.",
  )
  .refine(
    (v) => v.equipmentId !== v.attachmentId,
    "A machine cannot be its own attachment.",
  );

const hours = z
  .string()
  .regex(
    /^\d{1,12}(\.\d{1,4})?$/,
    "Enter non-negative hours with up to four decimal places.",
  );
const price = z
  .string()
  .regex(
    /^\d{1,14}(\.\d{1,2})?$/,
    "Enter a non-negative amount with up to two decimal places.",
  );
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9-]{1,31}$/, "Use 2–32 letters, digits or hyphens.");
const label = z.string().trim().min(2).max(100);
export const newType = z.strictObject({
  name: label,
  serviceId: uuid.optional(),
});
export const profileInput = z.strictObject({
  specifications: z.string().trim().max(1000),
  rate: z
    .strictObject({ amount: price, unit: z.enum(["HOUR", "ACRE"]) })
    .nullable(),
  intervalHours: hours
    .refine((v) => Number(v) > 0, "Interval must be positive.")
    .nullable(),
  lastServiceHours: hours.nullable(),
});
export const updateFields = profileInput.extend({
  name: label,
  engineHours: hours.nullable(),
  compatibleIds: z
    .array(uuid)
    .max(500)
    .refine((v) => new Set(v).size === v.length, "Duplicate compatibility."),
});
export const createInput = updateFields.extend({
  code,
  typeId: uuid,
  isAttachment: z.boolean(),
  registration: z
    .string()
    .trim()
    .toUpperCase()
    .max(40)
    .regex(/^[A-Z0-9 -]*$/)
    .optional(),
});
export const editInput = updateFields.extend({ updatedAt: dateTime });
export const retireInput = z.strictObject({
  updatedAt: dateTime,
  reason: z.string().trim().min(3).max(300),
});
export const statusInput = retireInput
  .extend({
    status: z.enum([
      EquipmentStatus.AVAILABLE,
      EquipmentStatus.MAINTENANCE,
      EquipmentStatus.BREAKDOWN,
    ]),
    verified: z.boolean(),
  })
  .refine(
    (v) => v.status !== "AVAILABLE" || v.verified,
    "Verify readiness before returning equipment to service.",
  );
export const meterInput = z.strictObject({
  updatedAt: dateTime,
  engineHours: hours,
});
export type CreateInput = z.infer<typeof createInput>;
export type EditInput = z.infer<typeof editInput>;
export type ProfileInput = z.infer<typeof profileInput>;

import { z } from "zod";
import { id } from "@agriflow/shared";
export { listSchema } from "@agriflow/shared";
export const groupInput = z.strictObject({
  name: z.string().trim().min(2).max(100),
  villageId: id.optional(),
  representativeId: id.optional(),
  contactNumber: z
    .string()
    .regex(/^\+?\d{10,15}$/)
    .optional(),
  notes: z.string().max(2000).optional(),
  memberIds: z
    .array(id)
    .max(1200)
    .refine((v) => new Set(v).size === v.length, "Members must be unique"),
});
import { money } from "../farmers/operations.js";
export const rateInput = z
  .strictObject({
    serviceId: id,
    rate: money,
    validFrom: z.iso.datetime({ offset: true }),
    validUntil: z.iso.datetime({ offset: true }).optional(),
  })
  .refine(
    (v) => !v.validUntil || Date.parse(v.validUntil) > Date.parse(v.validFrom),
    "Rate expiry must follow its start",
  );

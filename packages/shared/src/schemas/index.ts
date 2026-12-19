import { z } from "zod";
import { EnquirySource } from "../constants/index.ts";
export const id = z.uuid();
export const dateTime = z.iso.datetime({ offset: true });
export const loginSchema = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .max(72)
    .refine(
      (v) => new TextEncoder().encode(v).length <= 72,
      "Password exceeds 72 bytes",
    ),
});
export const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).default(""),
  status: z.string().max(60).default(""),
  sort: z.enum(["title", "status", "createdAt"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export const enquirySchema = z.strictObject({
  contactName: z.string().trim().min(2).max(80),
  phone: z.string().regex(/^\+?\d{10,15}$/),
  source: z.enum(EnquirySource),
  notes: z.string().trim().max(1000).optional(),
  farmerId: id.optional(),
});
export const rainfallSchema = z.strictObject({
  villageId: id,
  measuredAt: dateTime,
  millimeters: z.coerce.number().nonnegative().max(5000),
});
const amount = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/);
const quantity = z.string().regex(/^\d{1,12}(\.\d{1,4})?$/);
const positive = quantity.refine((v) => Number(v) > 0);
export const bookingInput = z.strictObject({
  enquiryId: id.optional(),
  originalRequestTimestamp: dateTime.optional(),
  groupRateId: id.optional(),
  farmerId: id,
  fieldId: id,
  groupId: id.optional(),
  serviceId: id,
  requestedDate: dateTime,
  estimatedArea: positive,
  estimatedDuration: positive,
});
export const allocationInput = z
  .strictObject({
    bookingId: id,
    equipmentId: id,
    attachmentId: id.optional(),
    operatorId: id,
    scheduledStart: dateTime,
    scheduledEnd: dateTime,
  })
  .refine(
    (v) =>
      v.equipmentId !== v.attachmentId &&
      Date.parse(v.scheduledStart) < Date.parse(v.scheduledEnd),
    "Invalid resources or interval",
  );
export const completedJob = z
  .strictObject({
    jobId: id,
    fieldId: id.optional(),
    attachmentId: id.optional(),
    serviceId: id.optional(),
    actualStart: dateTime.optional(),
    actualEnd: dateTime.optional(),
    completedAt: dateTime.optional(),
    meteredHours: quantity.optional(),
    operatorWorkingHours: quantity.optional(),
    fuelLogIds: z.array(id).optional(),
    bookingId: id,
    farmerId: id,
    equipmentId: id,
    operatorId: id,
    actualArea: positive,
    startMeter: quantity,
    endMeter: quantity,
    nonBillableHours: quantity,
    billableHours: quantity,
    fuelCost: amount,
    farmerConfirmation: z.literal(true),
    appliedRentalRate: amount,
  })
  .refine((v) => Number(v.endMeter) >= Number(v.startMeter), "Meter decreased");
export const unavailable = z
  .strictObject({
    equipmentId: id,
    unavailableFrom: dateTime,
    expectedAvailableAt: dateTime.optional(),
    reason: z.string().trim().min(1).max(500),
    breakdownId: id.optional(),
    maintenanceId: id.optional(),
  })
  .refine(
    (v) =>
      Boolean(v.breakdownId) !== Boolean(v.maintenanceId) &&
      (!v.expectedAvailableAt ||
        Date.parse(v.expectedAvailableAt) > Date.parse(v.unavailableFrom)),
    "Expected exactly one source and valid dates",
  );

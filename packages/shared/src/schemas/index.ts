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

// Member 1 command schemas (strict, aligned with existing Prisma schema)
export const roleEnum = z.enum([
  "OWNER",
  "DISPATCHER",
  "OPERATOR",
  "MECHANIC",
  "FARMER",
]);
export const createUserSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .max(72)
    .refine(
      (v) => new TextEncoder().encode(v).length <= 72,
      "Password exceeds 72 bytes",
    ),
  role: roleEnum,
  hourlyWage: amount.optional(),
});
export const updateUserSchema = z
  .strictObject({
    name: z.string().trim().min(2).max(100).optional(),
    role: roleEnum.optional(),
    active: z.boolean().optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined || v.role !== undefined || v.active !== undefined,
    "Provide at least one field to update",
  );

export const preferredWindowSchema = z.enum([
  "ANY",
  "MORNING",
  "AFTERNOON",
  "EVENING",
]);
export const createBookingSchema = z.strictObject({
  farmerId: id,
  fieldId: id,
  groupId: id.optional(),
  serviceId: id,
  enquiryId: id.optional(),
  requestedDate: dateTime,
  estimatedArea: positive,
  estimatedDuration: positive,
  urgency: z.coerce.number().int().min(1).max(5).default(3),
  preferredWindow: preferredWindowSchema.default("ANY"),
  attachmentRequired: z.boolean().default(false),
  reason: z.string().trim().max(1000).optional(),
  autoQueue: z.boolean().default(true),
  batchId: id.optional(),
});
export const createGroupBookingSchema = z.strictObject({
  groupId: id,
  serviceId: id,
  requestedDate: dateTime,
  urgency: z.coerce.number().int().min(1).max(5).default(3),
  preferredWindow: preferredWindowSchema.default("ANY"),
  reason: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.strictObject({
        farmerId: id,
        fieldId: id,
        estimatedArea: positive,
        estimatedDuration: positive,
      }),
    )
    .min(1)
    .max(25),
});
export const updateBookingSchema = z
  .strictObject({
    requestedDate: dateTime.optional(),
    estimatedArea: positive.optional(),
    estimatedDuration: positive.optional(),
    serviceId: id.optional(),
    urgency: z.coerce.number().int().min(1).max(5).optional(),
    reason: z.string().trim().max(1000).optional(),
  })
  .refine(
    (v) =>
      v.requestedDate !== undefined ||
      v.estimatedArea !== undefined ||
      v.estimatedDuration !== undefined ||
      v.serviceId !== undefined ||
      v.urgency !== undefined ||
      v.reason !== undefined,
    "Provide at least one field to update",
  );
export const bookingNoteSchema = z.strictObject({
  note: z.string().trim().min(1).max(1000),
});
export const cancelBookingSchema = z.strictObject({
  reason: z.string().trim().min(3).max(500),
});
export const rescheduleBookingSchema = z.strictObject({
  newDate: dateTime.optional(),
  reason: z.string().trim().min(3).max(500),
});
export const queueOverrideSchema = z.strictObject({
  priority: z.coerce.number().int().min(0).max(100),
  reason: z.string().trim().min(5).max(500),
});
export const scheduleRecommendSchema = z.strictObject({
  bookingIds: z.array(id).max(20).optional(),
  date: dateTime.optional(),
  maxPerBooking: z.coerce.number().int().min(1).max(5).default(3),
});
export const rejectRecommendationSchema = z.strictObject({
  bookingId: id,
  equipmentId: id.optional(),
  operatorId: id.optional(),
  reason: z.string().trim().min(3).max(500),
});
export const operatorAvailabilitySchema = z
  .strictObject({
    operatorId: id,
    startsAt: dateTime,
    endsAt: dateTime,
    available: z.boolean(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine(
    (v) => Date.parse(v.startsAt) < Date.parse(v.endsAt),
    "End time must be after start time",
  );
export const operatorUnavailabilitySchema = z
  .strictObject({
    operatorId: id,
    startTime: dateTime,
    endTime: dateTime,
    reason: z.string().trim().min(3).max(500),
  })
  .refine(
    (v) => Date.parse(v.startTime) < Date.parse(v.endTime),
    "End time must be after start time",
  );
export const breakdownDisruptionSchema = z
  .strictObject({
    equipmentId: id,
    unavailableFrom: dateTime,
    expectedAvailableAt: dateTime.optional(),
    reason: z.string().trim().min(3).max(500),
    breakdownId: id.optional(),
  })
  .refine(
    (v) =>
      !v.expectedAvailableAt ||
      Date.parse(v.expectedAvailableAt) > Date.parse(v.unavailableFrom),
    "Expected available time must be after unavailable start time",
  );
export const jobCompletedEventSchema = z.strictObject({
  bookingId: id,
  allocationId: id,
  completedAt: dateTime,
});
export const weatherRescheduleSchema = z.strictObject({
  bookingIds: z.array(id).min(1).max(50),
  reason: z.string().trim().min(3).max(500),
  newDate: dateTime.optional(),
});
export const weatherRuleSchema = z.strictObject({
  cropId: id,
  thresholdMm: z.coerce.number().positive().max(5000),
  windowDays: z.coerce.number().int().min(1).max(30),
});
export const updateSettingSchema = z.strictObject({
  key: z.string().trim().min(1).max(120),
  value: z.unknown(),
  description: z.string().trim().max(500).optional(),
  reason: z.string().trim().max(500).optional(),
});

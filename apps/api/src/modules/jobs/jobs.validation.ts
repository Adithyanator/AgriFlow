import { z } from "zod";
import { id, dateTime } from "@agriflow/shared";
import { quantity, positiveQuantity } from "../farmers/operations.js";
export { listSchema } from "@agriflow/shared";
export const startInput = z.strictObject({ startMeter: quantity });
export const pauseInput = z.strictObject({
  reason: z.enum(["SOIL", "RAIN", "BREAKDOWN", "FARMER_DELAY", "OTHER"]),
  notes: z.string().trim().max(500).default(""),
  engineRunning: z.boolean(),
});
export const finishInput = z.strictObject({
  endMeter: quantity,
  actualArea: positiveQuantity,
});
export const confirmInput = z.strictObject({
  farmerId: id,
  acknowledgement: z.string().trim().min(5).max(500),
});
export const disputeInput = z.strictObject({
  reason: z.string().trim().min(5).max(500),
});
export const approvalInput = z.strictObject({
  downtimeId: id,
  engineHours: quantity,
  reason: z.string().trim().min(5).max(500),
});
export const downtimeInput = z
  .strictObject({
    startedAt: dateTime,
    endedAt: dateTime,
    reason: z.string().trim().min(2).max(500),
    engineRunning: z.boolean(),
  })
  .refine(
    (v) => Date.parse(v.endedAt) > Date.parse(v.startedAt),
    "End must follow start",
  );

import { z } from "zod";
import { id, dateTime } from "@agriflow/shared";
import { positiveQuantity, money } from "../farmers/operations.js";
export { listSchema } from "@agriflow/shared";
export const fuelInput = z.strictObject({
  idempotencyKey: id,
  jobId: id,
  equipmentId: id,
  liters: positiveQuantity,
  pricePerLiter: money,
  filledAt: dateTime,
});

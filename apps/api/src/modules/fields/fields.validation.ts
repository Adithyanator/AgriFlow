import { z } from "zod";
import { id } from "@agriflow/shared";
import { positiveQuantity } from "../farmers/operations.js";
export { listSchema } from "@agriflow/shared";
export const conversionInput = z.strictObject({
  villageId: id,
  area: positiveQuantity,
  unit: z.enum(["ACRE", "BIGHA", "HECTARE"]),
});
export const fieldInput = conversionInput.extend({
  farmerId: id,
  name: z.string().trim().min(2).max(100),
  cropId: id,
  seasonId: id,
});

import { z } from "zod";
import { enquirySchema as base, id, dateTime } from "@agriflow/shared";
import { positiveQuantity, phone } from "../farmers/operations.js";
export { listSchema } from "@agriflow/shared";
const optionalId = z.preprocess(
  (v) => (v === "" ? undefined : v),
  id.optional(),
);
export const enquirySchema = base
  .extend({
    phone,
    farmerId: optionalId,
    villageId: optionalId,
    serviceId: optionalId,
    fieldId: optionalId,
    cropId: optionalId,
    originalArea: z.preprocess(
      (v) => (v === "" ? undefined : v),
      positiveQuantity.optional(),
    ),
    originalUnit: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.enum(["ACRE", "BIGHA", "HECTARE"]).optional(),
    ),
    requestedDate: z.preprocess(
      (v) => (v === "" ? undefined : v),
      dateTime.optional(),
    ),
    callbackRequired: z.preprocess(
      (v) => (v === "true" ? true : v === "false" ? false : v),
      z.boolean().default(false),
    ),
  })
  .refine(
    (v) => Boolean(v.originalArea) === Boolean(v.originalUnit),
    "Provide both original area and unit",
  );

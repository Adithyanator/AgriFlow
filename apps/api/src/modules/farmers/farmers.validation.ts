import { z } from "zod";
import { id } from "@agriflow/shared";
import { phone } from "./operations.js";
export { listSchema } from "@agriflow/shared";
export const farmerInput = z.strictObject({
  name: z.string().trim().min(2).max(100),
  phone,
  villageId: id,
  alternatePhone: phone.optional(),
  address: z.string().trim().max(500).optional(),
  language: z.enum(["hi", "en"]).default("hi"),
  notes: z.string().trim().max(2000).optional(),
  active: z.boolean().default(true),
});

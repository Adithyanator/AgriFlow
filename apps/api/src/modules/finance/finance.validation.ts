import { InvoiceStatus, listSchema } from "@agriflow/shared";
import { z } from "zod";
export { listSchema };

export const invoiceFilters = listSchema
  .extend({
    status: z.union([z.enum(InvoiceStatus), z.literal("")]).default(""),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    overdue: z.literal("true").optional(),
  })
  .refine(
    (f) => !f.from || !f.to || f.from <= f.to,
    "Start date must precede end date.",
  );
export type InvoiceFilters = z.infer<typeof invoiceFilters>;
export const voidInput = z.strictObject({
  reason: z.string().trim().min(5).max(300),
});

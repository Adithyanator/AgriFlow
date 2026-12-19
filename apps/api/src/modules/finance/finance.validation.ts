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
const receiptAmount = z
  .string()
  .regex(/^\d{1,14}(\.\d{1,2})?$/)
  .refine((v) => /[1-9]/.test(v), "Amount must be positive.");
export const paymentInput = z
  .strictObject({
    idempotencyKey: z.string().trim().min(8).max(128),
    farmerId: z.string().uuid(),
    paidAt: z.iso
      .datetime({ offset: true })
      .refine(
        (v) => Date.parse(v) <= Date.now(),
        "Payment cannot be in the future.",
      )
      .optional(),
    amount: receiptAmount,
    method: z.enum(["CASH", "UPI"]),
    reference: z.string().trim().min(1).max(128).optional(),
    allocations: z
      .array(
        z.strictObject({ invoiceId: z.string().uuid(), amount: receiptAmount }),
      )
      .min(1)
      .max(100),
  })
  .refine(
    (v) =>
      new Set(v.allocations.map((a) => a.invoiceId)).size ===
      v.allocations.length,
    "Each invoice can appear only once.",
  )
  .refine(
    (v) => v.method !== "UPI" || !!v.reference,
    "An external UPI transaction reference is required.",
  );

import { Prisma } from "@prisma/client";
import { z } from "zod";
import { HttpError } from "../../utils/http.js";
export const quantity = z
  .string()
  .regex(
    /^\d{1,12}(\.\d{1,4})?$/,
    "Use a decimal with at most four decimal places",
  );
export const positiveQuantity = quantity.refine(
  (v) => new Prisma.Decimal(v).gt(0),
  "Must be positive",
);
export const money = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, "Use at most two decimal places");
export const phone = z
  .string()
  .trim()
  .regex(/^\+?\d{10,15}$/)
  .transform((v) =>
    v.replace(/^\+91(?=\d{10}$)/, "").replace(/^91(?=\d{10}$)/, ""),
  );
export function conflict(message: string): never {
  throw new HttpError(409, "CONFLICT", message);
}
export function missing(message = "Record not found."): never {
  throw new HttpError(404, "NOT_FOUND", message);
}
export function unavailable(message: string): never {
  throw new HttpError(501, "INTEGRATION_UNAVAILABLE", message);
}
export async function audit(
  tx: Prisma.TransactionClient,
  actorId: string,
  entity: string,
  entityId: string,
  action: string,
  payload?: Prisma.InputJsonValue,
) {
  await tx.auditLog.create({
    data: { actorId, entity, entityId, action, payload },
  });
}

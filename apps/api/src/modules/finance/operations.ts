import { Prisma } from "@prisma/client";
import { type Account } from "@agriflow/shared";
import { type RequestHandler } from "express";
import { z } from "zod";
import { HttpError, ok } from "../../utils/http.js";
import { db } from "../../lib/db.js";
import { Money } from "./invoice-math.js";
export type Tx = Prisma.TransactionClient;
export const amount = z
  .string()
  .regex(
    /^\d{1,14}(\.\d{1,2})?$/,
    "Enter rupees with up to two decimal places.",
  )
  .transform((v) => new Money(v).toFixed(2));
export const positive = amount.refine(
  (v) => new Money(v).gt(0),
  "Amount must be positive.",
);
export const note = z.string().trim().min(3).max(400);
export const date = z.iso
  .datetime({ offset: true })
  .transform((v) => new Date(v));
export function ensure(valid: unknown, message: string): asserts valid {
  if (!valid) throw new HttpError(409, "CONFLICT", message);
}
export function owner(actor: Account) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
}
export function audit(
  tx: Tx,
  actor: Account,
  entity: string,
  entityId: string,
  action: string,
  payload: Prisma.InputJsonObject = {},
) {
  return tx.auditLog.create({
    data: { actorId: actor.id, entity, entityId, action, payload },
  });
}
export async function lock(tx: Tx, key: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
}
export function command<T>(
  schema: z.ZodType<T>,
  fn: (tx: Tx, actor: Account, input: T) => Promise<unknown>,
): RequestHandler {
  return async (req, res) => {
    const input = schema.parse(req.body);
    try {
      const data = await db.$transaction(
        (tx) => fn(tx, res.locals.account, input),
        { isolationLevel: "ReadCommitted", timeout: 12000 },
      );
      ok(res, data);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2002")
          throw new HttpError(
            409,
            "DUPLICATE",
            "This reference or record already exists.",
          );
        if (["P2025", "P2003"].includes(e.code))
          throw new HttpError(404, "NOT_FOUND", "Record not found.");
        if (e.code === "P2034")
          throw new HttpError(409, "RETRY", "Concurrent update. Please retry.");
      }
      throw e;
    }
  };
}

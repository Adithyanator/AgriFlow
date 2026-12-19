import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { invoiceRows } from "./invoice-reads.js";
import { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
import { HttpError } from "../../utils/http.js";
import { invoiceTotals } from "./invoice-math.js";
import { paymentInput } from "./finance.validation.js";
export const listpayments: Read = async (actor) =>
  (
    await db.payment.findMany({
      where:
        actor.role === "FARMER"
          ? { farmer: { userId: actor.id }, status: "POSTED" }
          : {},
      include: { farmer: true },
    })
  ).map((p) =>
    row(p, p.farmer.name, p.status, {
      Farmer: p.farmer.name,
      Date: p.paidAt.toISOString(),
      Method: p.method,
      Amount: "₹" + p.amount,
    }),
  );
export const listkhata: Read = async (actor) => invoiceRows(actor);
export const listdeposits: Read = async () =>
  (
    await db.deposit.findMany({
      include: {
        rental: {
          include: { tool: true, farmer: true, damageAssessment_rental: true },
        },
        refund_deposit: true,
      },
    })
  ).map((d) =>
    row(d, d.rental.tool.name, d.status, {
      Tool: d.rental.tool.name,
      Holder: d.rental.farmer.name,
      Deposit: "₹" + d.amount,
      Damage: d.rental.damageAssessment_rental
        .map((a) => "₹" + a.amount)
        .join(", "),
      Refund: d.refund_deposit ? "₹" + d.refund_deposit.amount : undefined,
    }),
  );

type PaymentInput = {
  idempotencyKey: string;
  farmerId: string;
  amount: string;
  method: "CASH" | "UPI";
  reference?: string;
  paidAt?: string;
  allocations: { invoiceId: string; amount: string }[];
};
export async function recordPayment(actor: Account, input: PaymentInput) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
  input = paymentInput.parse(input);
  const amount = new Prisma.Decimal(input.amount);
  if (amount.lte(0))
    throw new HttpError(400, "VALIDATION_ERROR", "Amount must be positive.");
  const allocated = input.allocations.reduce(
    (sum, a) => sum.plus(a.amount),
    new Prisma.Decimal(0),
  );
  if (!allocated.eq(amount))
    throw new HttpError(
      400,
      "VALIDATION_ERROR",
      "Allocations must equal payment amount.",
    );
  return db.$transaction(
    async (tx) => {
      // Serialize duplicate keys before looking up their committed receipt.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.idempotencyKey}))::text`;
      const existing = await tx.payment.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { paymentAllocation_payment: true },
      });
      if (existing) {
        const same =
          existing.status === "POSTED" &&
          (!input.paidAt ||
            existing.paidAt.getTime() === Date.parse(input.paidAt)) &&
          existing.farmerId === input.farmerId &&
          existing.amount.eq(amount) &&
          existing.method === input.method &&
          existing.reference === (input.reference ?? null) &&
          existing.paymentAllocation_payment.length ===
            input.allocations.length &&
          input.allocations.every((a) =>
            existing.paymentAllocation_payment.some(
              (x) => x.invoiceId === a.invoiceId && x.amount.eq(a.amount),
            ),
          );
        if (!same)
          throw new HttpError(
            409,
            "CONFLICT",
            "Idempotency key was used with a different payment.",
          );
        return existing;
      }
      if (input.reference)
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(1,hashtext(${input.reference}))::text`;
      if (
        input.reference &&
        (await tx.payment.findUnique({ where: { reference: input.reference } }))
      )
        throw new HttpError(
          409,
          "CONFLICT",
          "Payment reference already exists.",
        );
      const locked = [];
      for (const a of [...input.allocations].sort((a, b) =>
        a.invoiceId.localeCompare(b.invoiceId),
      )) {
        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id=${a.invoiceId}::uuid FOR UPDATE`;
        const invoice = await tx.invoice.findUnique({
          where: { id: a.invoiceId },
          include: {
            invoiceLine_invoice: true,
            paymentAllocation_invoice: {
              where: { payment: { status: "POSTED" } },
            },
          },
        });
        if (
          !invoice ||
          invoice.farmerId !== input.farmerId ||
          !["ISSUED", "PARTIALLY_PAID"].includes(invoice.status)
        )
          throw new HttpError(
            400,
            "VALIDATION_ERROR",
            "Invoice is not payable for this farmer.",
          );
        const { total: gross, collected } = invoiceTotals(
          invoice.invoiceLine_invoice,
          invoice.taxPercent,
          invoice.paymentAllocation_invoice,
        );
        const requested = new Prisma.Decimal(a.amount);
        if (requested.lte(0) || requested.gt(gross.minus(collected)))
          throw new HttpError(
            400,
            "VALIDATION_ERROR",
            "Allocation exceeds invoice balance.",
          );
        locked.push({ invoice, requested, balance: gross.minus(collected) });
      }
      const payment = await tx.payment.create({
        data: {
          farmerId: input.farmerId,
          idempotencyKey: input.idempotencyKey,
          reference: input.reference,
          amount,
          method: input.method,
          status: "POSTED",
          paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
          paymentAllocation_payment: {
            create: locked.map(({ invoice, requested }) => ({
              invoiceId: invoice.id,
              amount: requested,
            })),
          },
        },
        include: { paymentAllocation_payment: true },
      });
      for (const { invoice, requested, balance } of locked)
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { status: requested.eq(balance) ? "PAID" : "PARTIALLY_PAID" },
        });
      for (const { invoice, requested, balance } of locked)
        if (requested.eq(balance))
          await tx.creditArrangement.updateMany({
            where: { invoiceId: invoice.id },
            data: { status: "CLOSED" },
          });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "PAYMENT_POSTED",
          entity: "Payment",
          entityId: payment.id,
          payload: {
            amount: amount.toFixed(2),
            method: input.method,
            allocations: input.allocations,
          },
        },
      });
      return payment;
    },
    { isolationLevel: "ReadCommitted" },
  );
}

import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { invoiceRows } from "./invoice-reads.js";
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

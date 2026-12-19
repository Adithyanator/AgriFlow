import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
export async function invoiceRows(actor: Account) {
  const invoices = await db.invoice.findMany({
    where:
      actor.role === "FARMER"
        ? { farmer: { userId: actor.id }, status: { notIn: ["DRAFT", "VOID"] } }
        : {},
    include: {
      farmer: true,
      invoiceLine_invoice: true,
      paymentAllocation_invoice: { where: { payment: { status: "POSTED" } } },
      creditArrangement_invoice: true,
    },
  });
  return invoices.map((i) => {
    const total = i.invoiceLine_invoice
      .reduce(
        (s, l) => s.plus(l.quantity.mul(l.unitPrice)),
        new Prisma.Decimal(0),
      )
      .mul(i.taxPercent.div(100).plus(1))
      .toDecimalPlaces(2);
    const outstanding = i.paymentAllocation_invoice.reduce(
      (s, p) => s.minus(p.amount),
      total,
    );
    return row(i, i.number, i.status, {
      Bill: i.number,
      Farmer: i.farmer.name,
      Total: "₹" + total.toFixed(2),
      Outstanding: ["VOID", "DRAFT"].includes(i.status)
        ? "—"
        : "₹" + outstanding.toFixed(2),
      Due: i.dueAt?.toISOString(),
      Credit: i.creditArrangement_invoice?.status,
      Lines: i.invoiceLine_invoice
        .map((l) => l.description + " · " + l.quantity + " × ₹" + l.unitPrice)
        .join(", "),
    });
  });
}
export const listinvoices: Read = async (actor) => invoiceRows(actor);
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

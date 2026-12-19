import type { Account } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
import { invoiceTotals, Money } from "./invoice-math.js";
import { notifyUser } from "../notifications/notifications.service.js";

export async function remind(actor: Account, invoiceId: string) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id=${invoiceId}::uuid FOR UPDATE`;
    const bill = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        farmer: true,
        invoiceLine_invoice: true,
        paymentAllocation_invoice: { where: { payment: { status: "POSTED" } } },
      },
    });
    if (!bill || !["ISSUED", "PARTIALLY_PAID"].includes(bill.status))
      throw new HttpError(
        409,
        "CONFLICT",
        "A reminder requires an outstanding invoice.",
      );
    if (!bill.farmer.userId)
      throw new HttpError(
        409,
        "NO_PORTAL_ACCOUNT",
        "This farmer has no linked in-app account. No reminder was sent.",
      );
    const total = invoiceTotals(
      bill.invoiceLine_invoice,
      bill.taxPercent,
      bill.paymentAllocation_invoice,
    );
    if (total.outstanding.lte(0))
      throw new HttpError(
        409,
        "CONFLICT",
        "Invoice has no outstanding balance.",
      );
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const prior = await tx.auditLog.findFirst({
      where: { entityId: invoiceId, action: "CREDIT_REMINDER", reason: day },
    });
    if (prior) return { id: prior.id, repeated: true, channel: "IN_APP" };
    await notifyUser(
      tx,
      bill.farmer.userId,
      "Invoice payment reminder",
      `${bill.number}: ₹${total.outstanding.toFixed(2)} outstanding.`,
    );
    const audit = await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CREDIT_REMINDER",
        entity: "Invoice",
        entityId: invoiceId,
        reason: day,
      },
    });
    return { id: audit.id, repeated: false, channel: "IN_APP" };
  });
}

export async function villageTotals(actor: Account, q: string) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
  const bills = await db.invoice.findMany({
    where: {
      status: { notIn: ["DRAFT", "VOID"] },
      farmer: { village: { name: { contains: q, mode: "insensitive" } } },
    },
    include: {
      farmer: { select: { village: { select: { id: true, name: true } } } },
      invoiceLine_invoice: true,
      paymentAllocation_invoice: {
        where: { payment: { status: "POSTED" } },
        include: { payment: { select: { farmerId: true } } },
      },
    },
  });
  const groups = new Map<
    string,
    {
      id: string;
      name: string;
      billed: InstanceType<typeof Money>;
      collected: InstanceType<typeof Money>;
      overdue: InstanceType<typeof Money>;
    }
  >();
  const now = new Date();
  for (const b of bills) {
    const village = b.farmer.village;
    const value = groups.get(village.id) ?? {
      ...village,
      billed: new Money(0),
      collected: new Money(0),
      overdue: new Money(0),
    };
    const total = invoiceTotals(
      b.invoiceLine_invoice,
      b.taxPercent,
      b.paymentAllocation_invoice.filter(
        (a) => a.payment.farmerId === b.farmerId,
      ),
    );
    value.billed = value.billed.plus(total.total);
    value.collected = value.collected.plus(total.collected);
    if (b.dueAt && b.dueAt < now && total.outstanding.gt(0))
      value.overdue = value.overdue.plus(total.outstanding);
    groups.set(village.id, value);
  }
  return [...groups.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((v) => ({
      id: v.id,
      name: v.name,
      billed: v.billed.toFixed(2),
      collected: v.collected.toFixed(2),
      outstanding: v.billed.minus(v.collected).toFixed(2),
      overdue: v.overdue.toFixed(2),
    }));
}

export async function farmerChoices(actor: Account, q: string) {
  if (!["OWNER", "FARMER"].includes(actor.role))
    throw new HttpError(403, "FORBIDDEN", "Finance access required.");
  return db.farmer.findMany({
    where: {
      ...(actor.role === "FARMER" ? { userId: actor.id } : {}),
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { village: { name: { contains: q, mode: "insensitive" } } },
      ],
    },
    select: { id: true, name: true, village: { select: { name: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 100,
  });
}

export async function ledger(actor: Account, farmerId: string) {
  if (!["OWNER", "FARMER"].includes(actor.role))
    throw new HttpError(403, "FORBIDDEN", "Finance access required.");
  return db.$transaction(
    async (tx) => {
      const farmer = await tx.farmer.findFirst({
        where: {
          id: farmerId,
          ...(actor.role === "FARMER" ? { userId: actor.id } : {}),
        },
        select: { id: true, name: true, village: { select: { name: true } } },
      });
      if (!farmer) throw new HttpError(404, "NOT_FOUND", "Farmer not found.");
      const invoices = await tx.invoice.findMany({
        where: { farmerId, status: { notIn: ["DRAFT", "VOID"] } },
        include: {
          invoiceLine_invoice: true,
          paymentAllocation_invoice: {
            where: { payment: { status: "POSTED", farmerId } },
          },
          creditArrangement_invoice: true,
        },
        orderBy: [{ issuedAt: "asc" }, { id: "asc" }],
      });
      const receipts = await tx.payment.findMany({
        where: { farmerId, status: "POSTED" },
        select: {
          id: true,
          amount: true,
          method: true,
          reference: true,
          paidAt: true,
          paymentAllocation_payment: {
            select: { invoiceId: true, amount: true },
          },
        },
        orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      });
      let billed = new Money(0),
        collected = new Money(0),
        overdue = new Money(0);
      const now = new Date();
      const bills = invoices.map((invoice) => {
        const totals = invoiceTotals(
          invoice.invoiceLine_invoice,
          invoice.taxPercent,
          invoice.paymentAllocation_invoice,
        );
        billed = billed.plus(totals.total);
        collected = collected.plus(totals.collected);
        const late =
          !!invoice.dueAt && invoice.dueAt < now && totals.outstanding.gt(0);
        if (late) overdue = overdue.plus(totals.outstanding);
        return {
          id: invoice.id,
          number: invoice.number,
          status: invoice.status,
          total: totals.total.toFixed(2),
          outstanding: totals.outstanding.toFixed(2),
          dueAt: invoice.dueAt,
          overdue: late,
          credit: invoice.creditArrangement_invoice,
        };
      });
      return {
        farmer,
        bills,
        receipts,
        totals: {
          billed: billed.toFixed(2),
          collected: collected.toFixed(2),
          outstanding: billed.minus(collected).toFixed(2),
          overdue: overdue.toFixed(2),
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function setCredit(
  actor: Account,
  invoiceId: string,
  dueAt: Date,
  notes: string,
) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id=${invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || !["ISSUED", "PARTIALLY_PAID"].includes(invoice.status))
      throw new HttpError(
        409,
        "CONFLICT",
        "Credit requires a payable invoice.",
      );
    const credit = await tx.creditArrangement.upsert({
      where: { invoiceId },
      create: { invoiceId, dueAt, notes },
      update: { dueAt, notes, status: "OPEN" },
    });
    await tx.invoice.update({ where: { id: invoiceId }, data: { dueAt } });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "HARVEST_CREDIT_SET",
        entity: "Invoice",
        entityId: invoiceId,
        payload: { dueAt: dueAt.toISOString(), notes },
      },
    });
    return credit;
  });
}

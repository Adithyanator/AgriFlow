import { InvoiceStatus, type Account } from "@agriflow/shared";
import { Prisma } from "@prisma/client";
import { db } from "../../lib/db.js";
import { row } from "../../lib/resources.js";
import { HttpError } from "../../utils/http.js";
import type { InvoiceFilters } from "./finance.validation.js";
import { Money, invoiceTotals, lineAmount } from "./invoice-math.js";

const base = {
  farmer: { select: { name: true } },
  invoiceLine_invoice: {
    select: { quantity: true, unitPrice: true, description: true },
  },
  paymentAllocation_invoice: {
    where: { payment: { status: "POSTED" } },
    select: { amount: true, payment: { select: { farmerId: true } } },
  },
  creditArrangement_invoice: { select: { status: true } },
} satisfies Prisma.InvoiceInclude;

type Bill = Prisma.InvoiceGetPayload<{ include: typeof base }>;
const active = (bill: Bill) => !["DRAFT", "VOID"].includes(bill.status);
const statuses = (actor: Account) =>
  Object.values(InvoiceStatus).filter(
    (s) => actor.role === "OWNER" || !["DRAFT", "VOID"].includes(s),
  );
function scope(actor: Account): Prisma.InvoiceWhereInput {
  if (actor.role === "OWNER") return {};
  if (actor.role === "FARMER")
    return {
      farmer: { userId: actor.id },
      status: { notIn: ["DRAFT", "VOID"] },
    };
  throw new HttpError(403, "FORBIDDEN", "Invoice access denied.");
}

function where(
  actor: Account,
  filters: InvoiceFilters,
): Prisma.InvoiceWhereInput {
  const { q, status, from, to } = filters;
  const search = {
    contains: q.replace(/[\\_%]/g, "\\$&"),
    mode: "insensitive" as const,
  };
  const midnight = (day: string) => new Date(day + "T00:00:00+05:30");
  const end = to ? midnight(to) : undefined;
  if (end) end.setUTCDate(end.getUTCDate() + 1);
  return {
    AND: [
      scope(actor),
      {
        status: status || undefined,
        issuedAt:
          from || to
            ? { gte: from ? midnight(from) : undefined, lt: end }
            : undefined,
        OR: q ? [{ number: search }, { farmer: { name: search } }] : undefined,
      },
    ],
  };
}

function amounts(bill: Bill) {
  return invoiceTotals(
    bill.invoiceLine_invoice,
    bill.taxPercent,
    bill.paymentAllocation_invoice.filter(
      (p) => p.payment.farmerId === bill.farmerId,
    ),
  );
}
function project(bill: Bill, now: Date) {
  const a = amounts(bill),
    counted = active(bill);
  const outstanding = counted ? a.outstanding.toFixed(2) : null;
  const overdue = !!(
    counted &&
    bill.dueAt &&
    bill.dueAt < now &&
    a.outstanding.gt(0)
  );
  return {
    ...row(bill, bill.number, bill.status, {
      Bill: bill.number,
      Farmer: bill.farmer.name,
      Total: "₹" + a.total.toFixed(2),
      Outstanding: outstanding === null ? "—" : "₹" + outstanding,
      Due: bill.dueAt?.toISOString(),
      Credit: bill.creditArrangement_invoice?.status,
      Lines: bill.invoiceLine_invoice
        .map((l) => l.description + " · " + l.quantity + " × ₹" + l.unitPrice)
        .join(", "),
    }),
    number: bill.number,
    farmerName: bill.farmer.name,
    issuedAt: bill.issuedAt?.toISOString() ?? null,
    dueAt: bill.dueAt?.toISOString() ?? null,
    overdue,
    rounding: a.rounding.toFixed(2),
    subtotal: a.subtotal.toFixed(2),
    taxPercent: bill.taxPercent.toFixed(),
    tax: a.tax.toFixed(2),
    total: a.total.toFixed(2),
    collected: a.collected.toFixed(2),
    outstanding,
  };
}

// Preserve the shared Row projection used by the existing farmer and Khata screens.
export async function invoiceRows(actor: Account) {
  const now = new Date();
  return (
    await db.invoice.findMany({ where: scope(actor), include: base })
  ).map((b) => project(b, now));
}

export async function listBills(actor: Account, f: InvoiceFilters) {
  const { sort, order, page, limit } = f;
  const criteria = where(actor, f);
  return db.$transaction(
    async (tx) => {
      const now = new Date();
      if (f.overdue) criteria.dueAt = { lt: now };
      const offset = (page - 1) * limit;
      const orderBy = [
        { [sort === "title" ? "number" : sort]: order },
        { id: order },
      ];
      const bills = await tx.invoice.findMany({
        where: criteria,
        include: base,
        orderBy,
        ...(f.overdue ? {} : { skip: offset, take: limit }),
      });
      const rows = bills.map((b) => project(b, now));
      const late = f.overdue ? rows.filter((b) => b.overdue) : null;
      return {
        data: late ? late.slice(offset, offset + limit) : rows,
        meta: {
          page,
          limit,
          total: late?.length ?? (await tx.invoice.count({ where: criteria })),
          statuses: statuses(actor),
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function invoiceSummary(actor: Account, f: InvoiceFilters) {
  const bills = await db.invoice.findMany({
    where: where(actor, f),
    include: base,
  });
  let invoiced = new Money(0),
    collected = new Money(0),
    overdue = 0;
  const now = new Date();
  for (const b of bills) {
    if (!active(b)) continue;
    const a = amounts(b);
    const late = b.dueAt && b.dueAt < now && a.outstanding.gt(0);
    if (late) overdue++;
    if (f.overdue && !late) continue;
    invoiced = invoiced.plus(a.total);
    collected = collected.plus(a.collected);
  }
  return {
    invoiced: invoiced.toFixed(2),
    collected: collected.toFixed(2),
    outstanding: invoiced.minus(collected).toFixed(2),
    overdue,
  };
}

export async function billDetail(actor: Account, id: string) {
  const bill = await db.invoice.findFirst({
    where: { ...scope(actor), id },
    include: {
      ...base,
      farmer: {
        select: {
          name: true,
          phone: true,
          village: { select: { name: true } },
        },
      },
      _count: { select: { paymentAllocation_invoice: true } },
      invoiceLine_invoice: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          job: {
            select: {
              finishedAt: true,
              allocation: {
                select: {
                  equipment: { select: { name: true, registration: true } },
                  booking: {
                    select: {
                      field: { select: { farmerId: true } },
                      service: { select: { unit: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!bill) throw new HttpError(404, "NOT_FOUND", "Invoice not found.");
  return {
    ...project(bill, new Date()),
    farmer: bill.farmer,
    canVoid:
      actor.role === "OWNER" &&
      ["ISSUED", "DRAFT"].includes(bill.status) &&
      bill._count.paymentAllocation_invoice === 0,
    lines: bill.invoiceLine_invoice.map((l) => {
      const job =
        l.job?.allocation.booking.field.farmerId === bill.farmerId
          ? l.job
          : null;
      const suffix = l.description.match(/ · (HOUR|ACRE)$/)?.[1];
      return {
        id: l.id,
        description: suffix
          ? l.description.replace(/ · (HOUR|ACRE)$/, "")
          : l.description,
        unit: suffix ?? job?.allocation.booking.service.unit ?? null,
        quantity: l.quantity.toFixed(),
        unitPrice: l.unitPrice.toFixed(2),
        amount: lineAmount(l).toFixed(2),
        jobId: job ? l.jobId : null,
        equipment: job?.allocation.equipment ?? null,
        finishedAt: job?.finishedAt?.toISOString() ?? null,
      };
    }),
  };
}

export async function voidInvoice(actor: Account, id: string, reason: string) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id=${id}::uuid FOR UPDATE`;
      const bill = await tx.invoice.findUnique({
        where: { id },
        include: { paymentAllocation_invoice: { take: 1 } },
      });
      if (!bill) throw new HttpError(404, "NOT_FOUND", "Invoice not found.");
      if (bill.status === "VOID") return { id, status: bill.status };
      if (
        !["ISSUED", "DRAFT"].includes(bill.status) ||
        bill.paymentAllocation_invoice.length
      )
        throw new HttpError(
          409,
          "INVOICE_CONFLICT",
          "Only unallocated draft or issued invoices can be voided.",
        );
      const result = await tx.invoice.update({
        where: { id },
        data: { status: "VOID" },
        select: { id: true, status: true },
      });
      await tx.auditLog.create({
        data: {
          entity: "Invoice",
          entityId: id,
          actorId: actor.id,
          action: "finance.invoice_voided",
          reason,
        },
      });
      return result;
    },
    { isolationLevel: "Serializable" },
  );
}

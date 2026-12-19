import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { Prisma } from "@prisma/client";
async function summary() {
  const fleet = db.equipment.groupBy({
    by: ["status"],
    _count: true,
    where: { isAttachment: false, status: { not: "RETIRED" } },
  });
  const [invoices, active, machines, alerts] = await db.$transaction([
    db.invoice.findMany({
      where: { status: { notIn: ["DRAFT", "VOID"] } },
      include: {
        invoiceLine_invoice: true,
        paymentAllocation_invoice: { where: { payment: { status: "POSTED" } } },
      },
    }),
    db.booking.count({
      where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
    }),
    fleet,
    db.maintenanceRecord.count({ where: { status: { not: "DONE" } } }),
  ]);
  let total = new Prisma.Decimal(0),
    gross = new Prisma.Decimal(0),
    paid = new Prisma.Decimal(0);
  for (const i of invoices) {
    const subtotal = i.invoiceLine_invoice.reduce(
      (s, l) => s.plus(l.quantity.mul(l.unitPrice)),
      new Prisma.Decimal(0),
    );
    total = total.plus(subtotal.toDecimalPlaces(2));
    gross = gross.plus(
      subtotal.mul(i.taxPercent.div(100).plus(1)).toDecimalPlaces(2),
    );
    paid = i.paymentAllocation_invoice.reduce((s, p) => s.plus(p.amount), paid);
  }
  const available = machines.find((m) => m.status === "AVAILABLE")?._count ?? 0;
  return [
    row(
      { id: "00000000-0000-4000-8000-000000000001", createdAt: new Date() },
      "All time",
      "",
      {
        Revenue: total.toFixed(2),
        Collected: paid.toFixed(2),
        Outstanding: gross.minus(paid).toFixed(2),
        "Active bookings": active,
        Available: available,
        Unavailable: machines.reduce((n, m) => n + m._count, 0) - available,
        "Service alerts": alerts,
        ...Object.fromEntries(machines.map((m) => [m.status, m._count])),
      },
    ),
  ];
}
export const listdashboard: Read = async () => summary();

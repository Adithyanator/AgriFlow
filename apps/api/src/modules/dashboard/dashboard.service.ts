import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { Money } from "../finance/invoice-math.js";
import { dashboardBill, postedAllocations } from "./financials.js";
async function summary() {
  const fleet = db.equipment.groupBy({
    by: ["status"],
    _count: true,
    where: { isAttachment: false, status: { not: "RETIRED" } },
  });
  const [invoices, active, machines, alerts, receipts] = await db.$transaction([
    db.invoice.findMany({
      where: { status: { notIn: ["DRAFT", "VOID"] } },
      include: {
        invoiceLine_invoice: true,
        paymentAllocation_invoice: postedAllocations,
      },
    }),
    db.booking.count({
      where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
    }),
    fleet,
    db.maintenanceRecord.count({ where: { status: { not: "DONE" } } }),
    db.payment.aggregate({
      where: { status: "POSTED" },
      _sum: { amount: true },
    }),
  ]);
  let total = new Money(0),
    outstanding = new Money(0);
  for (const i of invoices) {
    const b = dashboardBill(i);
    total = total.plus(b.earned);
    outstanding = outstanding.plus(b.outstanding);
  }
  const available = machines.find((m) => m.status === "AVAILABLE")?._count ?? 0;
  return [
    row(
      { id: "00000000-0000-4000-8000-000000000001", createdAt: new Date() },
      "All time",
      "",
      {
        Revenue: total.toFixed(2),
        Collected: receipts._sum.amount?.toFixed(2) ?? "0.00",
        Outstanding: outstanding.toFixed(2),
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

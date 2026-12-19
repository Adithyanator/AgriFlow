import { z } from "zod";
import { db } from "../../lib/db.js";
import { invoiceTotals, Money, lineAmount } from "../finance/invoice-math.js";
export const period = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine((x) => x.from <= x.to, "Select a valid reporting period.");
export function range(input: z.infer<typeof period>) {
  const midnight = (s: string) => new Date(s + "T00:00:00+05:30");
  return {
    gte: midnight(input.from),
    lt: new Date(+midnight(input.to) + 86400000),
  };
}
export async function overview(input: z.infer<typeof period>) {
  const dates = range(input),
    now = new Date();
  const [
    equipment,
    bills,
    payments,
    jobs,
    expenses,
    fuel,
    active,
    service,
    overdueTools,
    stock,
    seasons,
  ] = await db.$transaction(
    [
      db.equipment.findMany({
        where: { status: { not: "RETIRED" } },
        select: { id: true, name: true, status: true, isAttachment: true },
      }),
      db.invoice.findMany({
        where: { status: { notIn: ["DRAFT", "VOID"] } },
        include: {
          farmer: { select: { village: { select: { name: true } } } },
          invoiceLine_invoice: {
            include: {
              job: {
                select: { allocation: { select: { equipmentId: true } } },
              },
            },
          },
          paymentAllocation_invoice: {
            where: { payment: { status: "POSTED" } },
          },
        },
      }),
      db.payment.findMany({
        where: { status: "POSTED", paidAt: dates },
        select: {
          id: true,
          paidAt: true,
          method: true,
          amount: true,
          farmer: { select: { name: true } },
        },
        orderBy: { paidAt: "desc" },
      }),
      db.job.findMany({
        where: {
          status: "COMPLETED",
          OR: [
            { completedAt: dates },
            { completedAt: null, finishedAt: dates },
          ],
        },
        select: {
          allocation: { select: { equipmentId: true } },
          billableHours: true,
        },
      }),
      db.expense.findMany({ where: { incurredAt: dates } }),
      db.fuelLog.findMany({
        where: { filledAt: dates },
        select: { equipmentId: true, cost: true, filledAt: true },
      }),
      db.booking.count({
        where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
      }),
      db.maintenanceRecord.count({ where: { status: { not: "DONE" } } }),
      db.toolRental.count({
        where: { status: { in: ["ACTIVE", "OVERDUE"] }, dueAt: { lt: now } },
      }),
      db.sparePart.findMany({
        select: {
          minimumStock: true,
          stockMovement_part: { select: { quantity: true } },
        },
      }),
      db.season.findMany({
        select: { id: true, name: true, startsAt: true, endsAt: true },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const zero = () => new Money(0);
  const machines = new Map(
    equipment
      .filter((e) => !e.isAttachment)
      .map((e) => [
        e.id,
        { ...e, revenue: zero(), cost: zero(), hours: zero() },
      ]),
  );
  const villages = new Map<string, InstanceType<typeof Money>>(),
    methods = new Map<string, InstanceType<typeof Money>>();
  let revenue = zero(),
    outstanding = zero(),
    overdue = zero(),
    collected = zero(),
    cost = zero();
  for (const b of bills) {
    const totals = invoiceTotals(
      b.invoiceLine_invoice,
      b.taxPercent,
      b.paymentAllocation_invoice,
    );
    outstanding = outstanding.plus(totals.outstanding);
    if (b.dueAt && b.dueAt < now) overdue = overdue.plus(totals.outstanding);
    const village = b.farmer.village.name;
    villages.set(
      village,
      (villages.get(village) ?? zero()).plus(totals.outstanding),
    );
    if (!b.issuedAt || b.issuedAt < dates.gte || b.issuedAt >= dates.lt)
      continue;
    revenue = revenue.plus(totals.subtotal);
    for (const l of b.invoiceLine_invoice) {
      const m = machines.get(l.job?.allocation.equipmentId ?? "");
      if (m) m.revenue = m.revenue.plus(lineAmount(l));
    }
  }
  for (const p of payments) {
    collected = collected.plus(p.amount);
    methods.set(p.method, (methods.get(p.method) ?? zero()).plus(p.amount));
  }
  for (const e of [
    ...expenses,
    ...fuel.map((f) => ({ amount: f.cost, equipmentId: f.equipmentId })),
  ]) {
    cost = cost.plus(e.amount);
    const m = machines.get(e.equipmentId ?? "");
    if (m) m.cost = m.cost.plus(e.amount);
  }
  for (const j of jobs) {
    const m = machines.get(j.allocation.equipmentId);
    if (m) m.hours = m.hours.plus(j.billableHours ?? 0);
  }
  const capacity = (+dates.lt - +dates.gte) / 3600000;
  const rows = [...machines.values()].map((m) => ({
    ...m,
    contribution: m.revenue.minus(m.cost).toFixed(2),
    utilization: m.hours.div(capacity).mul(100).toFixed(2),
    revenue: m.revenue.toFixed(2),
    hours: m.hours.toFixed(2),
    cost: m.cost.toFixed(2),
  }));
  const count = (s: string) => equipment.filter((e) => e.status === s).length;
  return {
    seasons,
    capacity,
    rows,
    methods: Object.fromEntries(methods),
    villages: Object.fromEntries(villages),
    payments: payments.slice(0, 6),
    metrics: {
      "Rental revenue": revenue.toFixed(2),
      Collected: collected.toFixed(2),
      "Operating costs": cost.toFixed(2),
      "Completed jobs": jobs.length,
      Outstanding: outstanding.toFixed(2),
      Overdue: overdue.toFixed(2),
      "Active bookings": active,
      Equipment: equipment.length,
      Available: count("AVAILABLE"),
      "In operation": count("IN_USE"),
      Maintenance: count("MAINTENANCE"),
      Breakdowns: count("BREAKDOWN"),
      "Service alerts": service,
      "Overdue tools": overdueTools,
      "Low stock": stock.filter(
        (p) =>
          p.stockMovement_part.reduce((n, m) => n + m.quantity, 0) <=
          p.minimumStock,
      ).length,
    },
  };
}

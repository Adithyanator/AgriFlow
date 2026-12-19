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
    locations,
    bookings,
    failures,
    services,
  ] = await db.$transaction(
    [
      db.equipment.findMany({
        where: { status: { not: "RETIRED" } },
        select: { id: true, name: true, status: true, isAttachment: true },
      }),
      db.invoice.findMany({
        where: { status: { notIn: ["DRAFT", "VOID"] } },
        include: {
          farmer: { select: { village: { select: { id: true, name: true } } } },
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
          allocation: {
            select: {
              equipmentId: true,
              booking: {
                select: {
                  field: {
                    select: { farmer: { select: { villageId: true } } },
                  },
                },
              },
            },
          },
          completedAt: true,
          finishedAt: true,
          billableHours: true,
          meteredHours: true,
          id: true,
          operatorTimesheet_job: { include: { payroll: true } },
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
      db.village.findMany({
        select: {
          id: true,
          name: true,
          _count: { select: { farmer_village: true } },
        },
      }),
      db.booking.findMany({
        where: { createdAt: dates },
        select: {
          field: { select: { farmer: { select: { villageId: true } } } },
        },
      }),
      db.breakdown.findMany({
        where: {
          reportedAt: { lt: dates.lt },
          OR: [
            { status: { not: "RESOLVED" } },
            { updatedAt: { gte: dates.gte } },
          ],
        },
      }),
      db.maintenanceRecord.findMany({
        where: {
          createdAt: { lt: dates.lt },
          OR: [{ performedAt: null }, { performedAt: { gte: dates.gte } }],
        },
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
        {
          ...e,
          jobs: [] as string[],
          operating: zero(),
          parts: zero(),
          fuel: zero(),
          repairs: zero(),
          wages: zero(),
          other: zero(),
          revenue: zero(),
          cost: zero(),
          hours: zero(),
          breakdown: 0,
          service: 0,
        },
      ]),
  );
  const areas = new Map(
    locations.map((v) => [
      v.id,
      {
        id: v.id,
        name: v.name,
        farmers: v._count.farmer_village,
        bookings: 0,
        jobs: 0,
        billed: zero(),
        collected: zero(),
        outstanding: zero(),
        overdue: zero(),
        invoices: [] as string[],
      },
    ]),
  );
  for (const b of bookings) {
    const a = areas.get(b.field.farmer.villageId);
    if (a) a.bookings++;
  }
  const elapsed = (start: Date, end: Date) =>
    Math.max(
      0,
      Math.min(+end, +now, +dates.lt) - Math.max(+start, +dates.gte),
    ) / 3600000;
  for (const b of failures) {
    const m = machines.get(b.equipmentId);
    if (m)
      m.breakdown += elapsed(
        b.reportedAt,
        b.status === "RESOLVED" ? b.updatedAt : now,
      );
  }
  for (const s of services) {
    const m = machines.get(s.equipmentId);
    if (m) m.service += elapsed(s.createdAt, s.performedAt ?? now);
  }
  const villages = new Map<string, InstanceType<typeof Money>>(),
    methods = new Map<string, InstanceType<typeof Money>>();
  let revenue = zero(),
    outstanding = zero(),
    overdue = zero(),
    collected = zero(),
    cost = zero();
  const trend = new Map<
    string,
    { income: InstanceType<typeof Money>; outlay: InstanceType<typeof Money> }
  >();
  function month(date: Date) {
    const key = new Date(+date + 19800000).toISOString().slice(0, 7);
    if (!trend.has(key)) trend.set(key, { income: zero(), outlay: zero() });
    return trend.get(key)!;
  }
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
    const a = areas.get(b.farmer.village.id);
    if (a) {
      a.invoices.push(b.id);
      a.billed = a.billed.plus(totals.total);
      a.collected = a.collected.plus(totals.collected);
      a.outstanding = a.outstanding.plus(totals.outstanding);
      if (b.dueAt && b.dueAt < now)
        a.overdue = a.overdue.plus(totals.outstanding);
    }
    const damage = b.invoiceLine_invoice
      .filter(
        (l) =>
          !l.jobId && !l.rentalId && l.description === "Damage beyond deposit",
      )
      .reduce((s, l) => s.plus(lineAmount(l)), zero());
    revenue = revenue.plus(totals.subtotal).minus(damage);
    const bucket = month(b.issuedAt);
    bucket.income = bucket.income.plus(totals.subtotal).minus(damage);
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
    ...fuel.map((f) => ({
      amount: f.cost,
      equipmentId: f.equipmentId,
      category: "Fuel",
      incurredAt: f.filledAt,
    })),
  ]) {
    cost = cost.plus(e.amount);
    const bucket = month(e.incurredAt);
    bucket.outlay = bucket.outlay.plus(e.amount);
    const m = machines.get(e.equipmentId ?? "");
    if (m) {
      m.cost = m.cost.plus(e.amount);
      const category =
        e.category === "Fuel"
          ? "fuel"
          : e.category === "Spare parts"
            ? "parts"
            : /repair|maintenance/i.test(e.category)
              ? "repairs"
              : "other";
      m[category] = m[category].plus(e.amount);
    }
  }
  for (const j of jobs) {
    const m = machines.get(j.allocation.equipmentId);
    const a = areas.get(j.allocation.booking.field.farmer.villageId);
    if (a) a.jobs++;
    const sheet = j.operatorTimesheet_job;
    const wage =
      sheet?.payroll && sheet.payroll.status !== "DRAFT"
        ? new Money(sheet.hours).times(sheet.payroll.hourlyWage)
        : zero();
    cost = cost.plus(wage);
    const bucket = month(j.completedAt ?? j.finishedAt!);
    bucket.outlay = bucket.outlay.plus(wage);
    if (m) {
      m.jobs.push(j.id);
      m.operating = m.operating.plus(j.meteredHours ?? 0);
      m.wages = m.wages.plus(wage);
      m.cost = m.cost.plus(wage);
      m.hours = m.hours.plus(j.billableHours ?? 0);
    }
  }
  const capacity = (+dates.lt - +dates.gte) / 3600000;
  const rows = [...machines.values()].map((m) => ({
    ...m,
    idle: Money.max(
      0,
      new Money(capacity).minus(m.hours).minus(m.breakdown).minus(m.service),
    ).toFixed(2),
    breakdown: m.breakdown.toFixed(2),
    service: m.service.toFixed(2),
    contribution: m.revenue.minus(m.cost).toFixed(2),
    utilization: m.hours.div(capacity).mul(100).toFixed(2),
    revenue: m.revenue.toFixed(2),
    hours: m.hours.toFixed(2),
    cost: m.cost.toFixed(2),
  }));
  const count = (s: string) => equipment.filter((e) => e.status === s).length;
  return {
    areas: [...areas.values()],
    seasons,
    capacity,
    trend: [...trend.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, v]) => ({
        month,
        earned: v.income.toFixed(2),
        cost: v.outlay.toFixed(2),
      })),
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

import { z } from "zod";
import { id } from "@agriflow/shared";
import { Router } from "express";
import { ok } from "../../utils/http.js";
import { authorize } from "../../middleware/auth.js";
import { db } from "../../lib/db.js";
import { command, owner, audit, ensure, lock } from "../finance/operations.js";
import { Money } from "../finance/invoice-math.js";
import { period, range } from "../dashboard/overview.js";
export const wages = Router();
export function wageTotal(hours: string[], rate: string) {
  const approved = hours.reduce((n, h) => n.plus(h), new Money(0));
  return { hours: approved.toFixed(4), total: approved.times(rate).toFixed(2) };
}
wages.get("/payroll/desk", authorize("payroll"), async (_req, res) => {
  const [workers, sheets, payroll] = await db.$transaction([
    db.operator.findMany({ include: { user: { select: { name: true } } } }),
    db.operatorTimesheet.findMany({
      include: {
        job: {
          select: {
            completedAt: true,
            operatorWorkingHours: true,
            status: true,
            usageRecordedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.payrollRecord.findMany({
      include: { operatorTimesheet_payroll: true },
      orderBy: { startsAt: "desc" },
    }),
  ]);
  const names = new Map(workers.map((w) => [w.id, w.user.name]));
  ok(res, {
    workers: workers.map((w) => ({
      id: w.id,
      name: w.user.name + " · ₹" + w.hourlyWage + "/h",
    })),
    sheets: sheets.map((s) => ({
      id: s.id,
      jobId: s.jobId,
      name: names.get(s.operatorId),
      date: s.job.completedAt,
      hours: s.hours,
      approved: !!s.payrollId,
      verified:
        s.job.status === "COMPLETED" &&
        !!s.job.usageRecordedAt &&
        !!s.job.operatorWorkingHours?.eq(s.hours),
    })),
    records: payroll.map((p) => ({
      id: p.id,
      name: names.get(p.operatorId),
      from: p.startsAt,
      to: p.endsAt,
      status: p.status,
      rate: p.hourlyWage,
      ...wageTotal(
        p.operatorTimesheet_payroll.map((t) => t.hours.toFixed()),
        p.hourlyWage.toFixed(),
      ),
    })),
  });
});
wages.post(
  "/payroll",
  authorize("payroll", true),
  command(
    z.strictObject({
      operatorId: id,
      key: id,
      from: z.iso.date(),
      to: z.iso.date(),
    }),
    async (tx, user, p) => {
      owner(user);
      const dates = range(period.parse({ from: p.from, to: p.to }));
      await lock(tx, "wage:" + p.operatorId);
      const op = await tx.operator.findUniqueOrThrow({
        where: { id: p.operatorId },
      });
      ensure(op.hourlyWage.gt(0), "Set an agreed wage before approval.");
      ensure(
        !(await tx.payrollRecord.findFirst({
          where: {
            operatorId: op.id,
            startsAt: { lt: dates.lt },
            endsAt: { gte: dates.gte },
          },
        })),
        "Overlapping payroll period.",
      );
      const sheets = await tx.operatorTimesheet.findMany({
        where: {
          operatorId: op.id,
          payrollId: null,
          job: {
            completedAt: dates,
            status: "COMPLETED",
            usageRecordedAt: { not: null },
          },
        },
        include: {
          job: {
            select: {
              operatorWorkingHours: true,
              allocation: { select: { operatorId: true } },
            },
          },
        },
      });
      ensure(
        sheets.length &&
          sheets.every(
            (s) =>
              s.job.allocation.operatorId === op.id &&
              s.job.operatorWorkingHours?.eq(s.hours) &&
              s.hours.gte(0),
          ),
        "No eligible time or working hours differ. Review timesheets.",
      );
      await tx.payrollRecord.create({
        data: {
          id: p.key,
          operatorId: op.id,
          hourlyWage: op.hourlyWage,
          startsAt: dates.gte,
          endsAt: new Date(+dates.lt - 1),
          status: "APPROVED",
        },
      });
      ensure(
        (
          await tx.operatorTimesheet.updateMany({
            where: { id: { in: sheets.map((s) => s.id) }, payrollId: null },
            data: { payrollId: p.key },
          })
        ).count === sheets.length,
        "Timesheets changed.",
      );
      await audit(
        tx,
        user,
        "PayrollRecord",
        p.key,
        "wages.approved",
        wageTotal(
          sheets.map((s) => s.hours.toFixed()),
          op.hourlyWage.toFixed(),
        ),
      );
      return { id: p.key };
    },
  ),
);
wages.post(
  "/payroll/pay",
  authorize("payroll", true),
  command(z.strictObject({ key: id, payrollId: id }), async (tx, user, p) => {
    owner(user);
    ensure(
      (
        await tx.payrollRecord.updateMany({
          where: { id: p.payrollId, status: "APPROVED" },
          data: { status: "PAID" },
        })
      ).count,
      "Select an approved unpaid record.",
    );
    await audit(tx, user, "PayrollRecord", p.payrollId, "wages.paid");
    return { id: p.payrollId };
  }),
);

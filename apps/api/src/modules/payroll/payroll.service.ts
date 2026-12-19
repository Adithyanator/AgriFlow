import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listpayroll: Read = async () =>
  (
    await db.payrollRecord.findMany({
      include: {
        operator: { include: { user: true } },
        operatorTimesheet_payroll: true,
      },
    })
  ).map((p) =>
    row(p, p.operator.user.name, p.status, {
      Operator: p.operator.user.name,
      Hours: p.operatorTimesheet_payroll
        .map((t) => t.hours.toString())
        .join(" + "),
      "Hourly wage": "₹" + p.hourlyWage,
    }),
  );

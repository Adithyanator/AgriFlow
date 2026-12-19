import { overview, period } from "../dashboard/overview.js";
import { ok } from "../../utils/http.js";
import { authorize } from "../../middleware/auth.js";
import { Router } from "express";
export const analytics = Router();
for (const mode of ["machines", "villages", "utilization"]) {
  analytics.get("/reports/" + mode, authorize("reports"), async (req, res) => {
    const d = await overview(period.parse(req.query));
    const rows =
      mode === "villages"
        ? d.areas.map((v) => ({
            id: v.id,
            name: v.name,
            values: {
              Farmers: v.farmers,
              Bookings: v.bookings,
              Jobs: v.jobs,
              Billed: v.billed.toFixed(2),
              Collected: v.collected.toFixed(2),
              Outstanding: v.outstanding.toFixed(2),
              Overdue: v.overdue.toFixed(2),
            },
            links: v.invoices.map((i) => "/finance/invoices/" + i),
          }))
        : d.rows.map((r) => ({
            id: r.id,
            name: r.name,
            values:
              mode === "machines"
                ? {
                    Jobs: r.jobs.length,
                    "Engine h": r.operating.toFixed(2),
                    "Billable h": r.hours,
                    "Earned ₹": r.revenue,
                    "Fuel ₹": r.fuel.toFixed(2),
                    "Repairs ₹": r.repairs.toFixed(2),
                    "Parts ₹": r.parts.toFixed(2),
                    "Wages ₹": r.wages.toFixed(2),
                    "Other ₹": r.other.toFixed(2),
                    "Costs ₹": r.cost,
                    "Contribution ₹": r.contribution,
                    "Use %": r.utilization,
                  }
                : {
                    "Billable h": r.hours,
                    "Capacity h": d.capacity,
                    "Idle h": r.idle,
                    "Service h": r.service,
                    "Breakdown h": r.breakdown,
                    "Use %": r.utilization,
                  },
            links: r.jobs.map((j) => "/jobs/" + j),
          }));
    ok(res, { rows, seasons: d.seasons });
  });
}

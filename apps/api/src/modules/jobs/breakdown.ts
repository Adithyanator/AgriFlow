import { z } from "zod";
import type { Account } from "@agriflow/shared";
import type { BreakdownReporting } from "../../lib/contracts.js";
import { db } from "../../lib/db.js";
import { audit, conflict, unavailable } from "../farmers/operations.js";
import { getJob } from "./execution.js";
export const breakdownPorts: { reporting?: BreakdownReporting } = {};
export const breakdownInput = z.strictObject({
  reason: z.string().trim().min(5).max(500),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
  location: z.string().trim().min(2).max(200),
});
export async function reportBreakdown(
  jobId: string,
  actor: Account,
  raw: unknown,
) {
  const input = breakdownInput.parse(raw);
  return db.$transaction(
    async (tx) => {
      const job = await getJob(tx, jobId, actor, true);
      if (!["IN_PROGRESS", "PAUSED"].includes(job.status))
        conflict("Report breakdowns against active work.");
      if (!breakdownPorts.reporting)
        unavailable(
          "Maintenance reporting is not connected. Contact the dispatcher; no breakdown reference has been created.",
        );
      const previous = job.breakdown_job.find((b) => b.status !== "RESOLVED");
      if (previous) return { breakdownId: previous.id };
      const now = new Date();
      const result = await breakdownPorts.reporting.create(
        {
          ...input,
          jobId,
          equipmentId: job.allocation.equipmentId,
          operatorId: job.allocation.operatorId,
          reportedById: actor.id,
          reportedAt: now.toISOString(),
        },
        tx,
      );
      const recorded = await tx.breakdown.findUnique({
        where: { id: result.breakdownId },
      });
      if (
        !recorded ||
        recorded.jobId !== jobId ||
        recorded.equipmentId !== job.allocation.equipmentId
      )
        conflict("Maintenance did not record the expected job breakdown.");
      if (job.status === "IN_PROGRESS") {
        await tx.jobDowntime.create({
          data: {
            jobId,
            startedAt: now,
            reason: "BREAKDOWN: " + input.reason,
            engineRunning: false,
            billable: false,
          },
        });
        await tx.job.update({
          where: { id: jobId },
          data: { status: "PAUSED" },
        });
        await tx.jobStatusHistory.create({
          data: { jobId, status: "PAUSED", actorId: actor.id },
        });
      }
      await audit(tx, actor.id, "Job", jobId, "job.breakdown_reported", {
        breakdownId: result.breakdownId,
      });
      return result;
    },
    { isolationLevel: "Serializable" },
  );
}

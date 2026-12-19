import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@prisma/client";
import { completedJob, type CompletedJob } from "@agriflow/shared";
import { z } from "zod";
import { HttpError } from "../../utils/http.js";
import type { VerifiedUsage } from "../../lib/contracts.js";
import { applyVerifiedMeters } from "../fleet/fleet.usage.js";
import { billingPolicy, invoiceTotals } from "./invoice-math.js";
import {
  conflict,
  source,
  verifyUsage,
  type SourceJob,
} from "./usage-validation.js";

type Tx = Prisma.TransactionClient;
type Charge = ReturnType<typeof verifyUsage>;
const action = "finance.usage_recorded";
const batch = z.array(completedJob).min(1).max(30);

async function priorIssue(
  tx: Tx,
  jobs: SourceJob[],
  charges: Charge[],
  key: string,
) {
  const existing = jobs.filter(
    (j) => j.invoiceLine_job || j.operatorTimesheet_job || j.usageRecordedAt,
  );
  if (!existing.length) return null;
  const invoiceId = jobs[0].invoiceLine_job?.invoiceId;
  if (!invoiceId || existing.length !== jobs.length)
    conflict(
      "Job billing records are incomplete or belong to another invoice.",
    );
  const logs = await tx.auditLog.findMany({
    where: {
      entity: "Job",
      entityId: { in: charges.map((c) => c.jobId) },
      action,
    },
    select: { entityId: true, payload: true },
  });
  const evidence = new Map(logs.map((l) => [l.entityId, l.payload]));
  for (const [index, job] of jobs.entries()) {
    const c = charges[index],
      line = job.invoiceLine_job,
      time = job.operatorTimesheet_job;
    if (
      !line ||
      !time ||
      line.invoiceId !== invoiceId ||
      line.invoice.issueKey !== key ||
      line.invoice.farmerId !== c.farmerId ||
      !line.quantity.eq(c.quantity) ||
      !line.unitPrice.eq(c.rate) ||
      time.operatorId !== c.operatorId ||
      !time.hours.eq(c.worked) ||
      !isDeepStrictEqual(evidence.get(job.id), { ...c.evidence, invoiceId })
    )
      conflict("The job already has a different usage record or charge.");
  }
  return invoiceId;
}

// One immutable issued invoice per call. A batch must be submitted together on its first delivery.
async function issueVerifiedBatch(
  inputs: CompletedJob[],
  tx: Tx,
): Promise<string> {
  const parsed = batch.parse(inputs);
  const byId = new Map(parsed.map((i) => [i.jobId, i]));
  const ids = [...byId.keys()].sort();
  if (
    ids.length !== parsed.length ||
    new Set(parsed.map((i) => i.farmerId)).size !== 1
  )
    conflict("Select distinct jobs for one farmer.");
  const issueKey = ids.length === 1 ? "job-" + ids[0] : "jobs-" + ids.join(",");
  await tx.$queryRaw`SELECT id FROM "Job" WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR UPDATE`;
  const jobs = await tx.job.findMany({
    where: { id: { in: ids } },
    include: source,
    orderBy: { id: "asc" },
  });
  if (jobs.length !== ids.length) conflict("A verified job was not found.");
  const charges = jobs.map((job) => {
    const input = byId.get(job.id);
    if (!input) conflict("Invalid job identifier.");
    return verifyUsage(job, input);
  });
  const previous = await priorIssue(tx, jobs, charges, issueKey);
  if (previous) return previous;
  const policy = billingPolicy(
    await tx.systemSetting.findMany({
      where: {
        key: { in: ["tax.machineHirePercent", "finance.invoiceDueDays"] },
      },
      select: { key: true, value: true },
    }),
  );
  const issuedAt = new Date();
  const dueAt = new Date(issuedAt);
  dueAt.setUTCDate(dueAt.getUTCDate() + policy.dueDays);
  const lines = charges.map((c) => ({
    jobId: c.jobId,
    quantity: c.quantity,
    unitPrice: c.rate,
    description: c.description,
  }));
  const totals = invoiceTotals(lines, policy.taxPercent, []);
  await applyVerifiedMeters(tx, charges);
  const invoice = await tx.invoice.create({
    data: {
      number:
        "AF-" +
        issuedAt.getUTCFullYear() +
        "-" +
        randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase(),
      farmerId: charges[0].farmerId,
      issueKey,
      issuedAt,
      dueAt,
      status: "ISSUED",
      taxPercent: policy.taxPercent,
      invoiceLine_invoice: { create: lines },
    },
    select: { id: true },
  });
  await tx.operatorTimesheet.createMany({
    data: charges.map((c) => ({
      operatorId: c.operatorId,
      jobId: c.jobId,
      hours: c.worked,
    })),
  });
  await tx.auditLog.createMany({
    data: [
      ...charges.map((c) => ({
        entity: "Job",
        entityId: c.jobId,
        actorId: c.actorId,
        action,
        payload: { ...c.evidence, invoiceId: invoice.id },
      })),
      {
        entity: "Invoice",
        entityId: invoice.id,
        actorId: charges[0].actorId,
        action: "finance.invoice_issued",
        payload: {
          jobIds: ids,
          total: totals.total.toFixed(2),
          taxPercent: policy.taxPercent.toFixed(4),
          dueAt: dueAt.toISOString(),
        },
      },
    ],
  });
  return invoice.id;
}

// A serializable snapshot cannot be refreshed inside the transaction. Propagate
// a retryable conflict to its owner, including SQLSTATE errors from row locks.
export async function recordVerifiedBatch(inputs: CompletedJob[], tx: Tx) {
  try {
    return await issueVerifiedBatch(inputs, tx);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" ||
        (error.code === "P2010" &&
          ["40001", "40P01"].includes(String(error.meta?.code))))
    )
      throw new HttpError(
        409,
        "RETRY_TRANSACTION",
        "Concurrent usage change. Retry the full job completion.",
      );
    throw error;
  }
}

export const verifiedUsage: VerifiedUsage = {
  async record(input, tx) {
    await recordVerifiedBatch([input], tx);
  },
};

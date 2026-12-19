import { completedJob, type Account } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
import { billingPolicy, invoiceTotals } from "./invoice-math.js";
import { source, verifyUsage, conflict } from "./usage-validation.js";

export async function issueInvoice(actor: Account, id: string) {
  if (actor.role !== "OWNER")
    throw new HttpError(403, "FORBIDDEN", "Owner access required.");
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id=${id}::uuid FOR UPDATE`;
      const bill = await tx.invoice.findUnique({
        where: { id },
        include: {
          invoiceLine_invoice: { include: { job: { include: source } } },
          paymentAllocation_invoice: { take: 1 },
        },
      });
      if (!bill) throw new HttpError(404, "NOT_FOUND", "Invoice not found.");
      if (bill.status === "VOID") conflict("A void invoice cannot be issued.");
      if (bill.status !== "DRAFT") return { id, status: bill.status };
      const lines = bill.invoiceLine_invoice;
      if (
        !lines.length ||
        bill.paymentAllocation_invoice.length ||
        bill.taxPercent.lt(0) ||
        bill.taxPercent.gt(100)
      )
        conflict("Review the draft lines, tax and allocations.");
      for (const line of lines) {
        const job = line.job;
        if (
          !job ||
          job.status !== "COMPLETED" ||
          !job.completedAt ||
          !job.usageRecordedAt ||
          job.allocation.status !== "RELEASED" ||
          job.allocation.booking.status !== "COMPLETED" ||
          !job.operatorWorkingHours
        )
          conflict("Each charge requires completed, verified work.");
        const dto = completedJob.safeParse(job.verifiedUsage);
        if (!dto.success) conflict("Missing verified completion evidence.");
        const charge = verifyUsage(job, dto.data);
        const time = job.operatorTimesheet_job;
        if (
          charge.farmerId !== bill.farmerId ||
          !line.quantity.eq(charge.quantity) ||
          !line.unitPrice.eq(charge.rate) ||
          !time ||
          time.operatorId !== charge.operatorId ||
          !time.hours.eq(charge.worked) ||
          job.allocation.equipment.isAttachment ||
          job.allocation.equipment.engineHours.lt(charge.endMeter)
        )
          conflict("Draft differs from verified usage, meter or timesheet.");
      }
      const { dueDays } = billingPolicy(
        await tx.systemSetting.findMany({
          where: { key: "finance.invoiceDueDays" },
        }),
      );
      const issuedAt = new Date(),
        dueAt = new Date(issuedAt.getTime() + dueDays * 86400000);
      const { total } = invoiceTotals(lines, bill.taxPercent, []);
      const result = await tx.invoice.update({
        where: { id },
        data: { issuedAt, dueAt, status: "ISSUED" },
        select: { id: true, status: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entity: "Invoice",
          entityId: id,
          action: "finance.invoice_issued",
          payload: {
            total: total.toFixed(2),
            dueAt: dueAt.toISOString(),
            jobs: lines.map((l) => l.jobId),
          },
        },
      });
      return result;
    },
    { isolationLevel: "RepeatableRead" },
  );
}

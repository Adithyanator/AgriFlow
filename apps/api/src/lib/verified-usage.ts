import { Prisma } from "@prisma/client";
import type { CompletedJob } from "@agriflow/shared";
import type { VerifiedUsage } from "./contracts.js";
import { HttpError } from "../utils/http.js";

/**
 * Transaction-bound VerifiedUsage adapter (Member 2 → Member 3 boundary).
 * Executes strictly inside the caller's Prisma transaction (never starts its own).
 *
 * Responsibilities inside the completion transaction:
 * 1. Re-verify persisted job, allocation, farmer, equipment, operator & confirmation.
 * 2. Update equipment engine hours monotonically (endMeter >= existing).
 * 3. Raise an OPEN MaintenanceRecord if an active MaintenanceRule interval is crossed.
 * 4. Create exactly one DRAFT Invoice + InvoiceLine for verified usage (idempotent).
 * 5. Create exactly one OperatorTimesheet for operator working/billable hours (idempotent).
 * 6. Record AuditLog entry linked to the job.
 */
export const verifiedUsageAdapter: VerifiedUsage = {
  async record(input: CompletedJob, tx: Prisma.TransactionClient) {
    const job = await tx.job.findUnique({
      where: { id: input.jobId },
      include: {
        farmerConfirmation_job: true,
        invoiceLine_job: { select: { id: true, invoiceId: true } },
        operatorTimesheet_job: { select: { id: true } },
        allocation: {
          include: {
            equipment: { include: { type: true } },
            operator: { include: { user: { select: { id: true } } } },
            booking: {
              include: {
                service: true,
                field: { include: { farmer: true } },
              },
            },
          },
        },
      },
    });

    if (!job) {
      throw new HttpError(404, "NOT_FOUND", "Job not found for verified usage.");
    }

    const { allocation } = job;
    const { booking } = allocation;
    if (
      booking.id !== input.bookingId ||
      booking.field.farmerId !== input.farmerId ||
      allocation.equipmentId !== input.equipmentId ||
      allocation.operatorId !== input.operatorId
    ) {
      throw new HttpError(
        409,
        "USAGE_MISMATCH",
        "Completed job payload does not match persisted booking or allocation records.",
      );
    }

    if (
      !input.farmerConfirmation ||
      job.farmerConfirmation_job?.status !== "CONFIRMED"
    ) {
      throw new HttpError(
        409,
        "CONFIRMATION_REQUIRED",
        "Verified farmer confirmation is required before recording usage.",
      );
    }

    // Idempotent guard: both downstream billing and timesheet entries already written
    if (job.invoiceLine_job && job.operatorTimesheet_job) {
      return;
    }

    const startMeter = new Prisma.Decimal(input.startMeter);
    const endMeter = new Prisma.Decimal(input.endMeter);
    const actualArea = new Prisma.Decimal(input.actualArea);
    const billableHours = new Prisma.Decimal(input.billableHours);
    const rate = new Prisma.Decimal(input.appliedRentalRate);

    if (endMeter.lt(startMeter)) {
      throw new HttpError(
        409,
        "INVALID_METER",
        "End meter reading cannot be less than start meter reading.",
      );
    }
    if (actualArea.lte(0)) {
      throw new HttpError(409, "INVALID_AREA", "Actual area must be positive.");
    }
    if (billableHours.isNegative() || rate.isNegative()) {
      throw new HttpError(
        409,
        "INVALID_USAGE",
        "Billable hours and rental rate must be non-negative.",
      );
    }

    // 1. Advance machine engine meter monotonically (never overwrite higher reading)
    if (endMeter.gt(allocation.equipment.engineHours)) {
      await tx.equipment.update({
        where: { id: allocation.equipmentId },
        data: { engineHours: endMeter },
      });
    }

    // 2. Flag due maintenance if an interval rule is reached and no open record exists
    const rules = await tx.maintenanceRule.findMany({
      where: { typeId: allocation.equipment.typeId },
    });
    for (const rule of rules) {
      const openRecord = await tx.maintenanceRecord.findFirst({
        where: {
          equipmentId: allocation.equipmentId,
          ruleId: rule.id,
          status: { not: "DONE" },
        },
        select: { id: true },
      });
      if (openRecord) continue;

      const lastDone = await tx.maintenanceRecord.findFirst({
        where: {
          equipmentId: allocation.equipmentId,
          ruleId: rule.id,
          status: "DONE",
        },
        orderBy: { performedHours: "desc" },
        select: { performedHours: true },
      });
      const baseline = lastDone?.performedHours ?? new Prisma.Decimal(0);
      const dueHours = baseline.plus(rule.intervalHours);
      if (endMeter.gte(dueHours)) {
        await tx.maintenanceRecord.create({
          data: {
            equipmentId: allocation.equipmentId,
            ruleId: rule.id,
            dueHours,
            status: "OPEN",
          },
        });
      }
    }

    // 3. Create one DRAFT Invoice + InvoiceLine for verified usage (idempotent by issueKey/jobId)
    let invoiceId = job.invoiceLine_job?.invoiceId ?? null;
    if (!job.invoiceLine_job) {
      const quantity =
        booking.service.unit === "HOUR" ? billableHours : actualArea;
      // Only create an invoice line when billable quantity is strictly positive (InvoiceLine CHECK constraint)
      if (quantity.gt(0)) {
        const taxSetting = await tx.systemSetting.findUnique({
          where: { key: "tax.machineHirePercent" },
        });
        const taxPercent = Number.isFinite(Number(taxSetting?.value))
          ? new Prisma.Decimal(Number(taxSetting?.value))
          : new Prisma.Decimal(0);
        const issueKey = `job-${job.id}`;
        const existingInvoice = await tx.invoice.findUnique({
          where: { issueKey },
          select: { id: true },
        });
        const invoice =
          existingInvoice ??
          (await tx.invoice.create({
            data: {
              number: `JOB-${job.id.slice(0, 8).toUpperCase()}`,
              farmerId: booking.field.farmerId,
              issueKey,
              status: "DRAFT",
              taxPercent,
            },
            select: { id: true },
          }));
        invoiceId = invoice.id;
        await tx.invoiceLine.create({
          data: {
            invoiceId: invoice.id,
            jobId: job.id,
            description: `${booking.service.name} (${actualArea.toFixed(2)} ac)`,
            quantity,
            unitPrice: rate,
          },
        });
      }
    }

    // 4. Create one OperatorTimesheet entry (idempotent by unique jobId)
    let timesheetId = job.operatorTimesheet_job?.id ?? null;
    if (!job.operatorTimesheet_job) {
      const workHours = input.operatorWorkingHours
        ? new Prisma.Decimal(input.operatorWorkingHours)
        : billableHours;
      const clampedHours = Prisma.Decimal.max(0, workHours);
      const timesheet = await tx.operatorTimesheet.create({
        data: {
          operatorId: allocation.operatorId,
          jobId: job.id,
          hours: clampedHours,
        },
        select: { id: true },
      });
      timesheetId = timesheet.id;
    }

    // 5. Audit entry linked to the job (uses the operator's userId or existing actor)
    await tx.auditLog.create({
      data: {
        actorId: allocation.operator.user.id,
        action: "VERIFIED_USAGE_RECORDED",
        entity: "Job",
        entityId: job.id,
        reason: "Verified field job usage recorded atomically",
        payload: {
          bookingId: booking.id,
          invoiceId,
          timesheetId,
          billableHours: input.billableHours,
          nonBillableHours: input.nonBillableHours,
          actualArea: input.actualArea,
          endMeter: input.endMeter,
          fuelCost: input.fuelCost,
        },
      },
    });
  },
};

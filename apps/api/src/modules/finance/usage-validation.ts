import { Prisma } from "@prisma/client";
import type { CompletedJob } from "@agriflow/shared";
import { HttpError } from "../../utils/http.js";
import { usage } from "../jobs/calculations.js";

export function conflict(message: string): never {
  throw new HttpError(409, "USAGE_CONFLICT", message);
}

export const source = {
  allocation: {
    include: {
      booking: {
        include: {
          field: { select: { farmerId: true } },
          service: { select: { name: true, unit: true } },
        },
      },
      operator: { select: { userId: true } },
      attachment: { select: { isAttachment: true } },
    },
  },
  jobStatusHistory_job: {
    where: { status: { in: ["COMPLETED", "AWAITING_CONFIRMATION"] } },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { actorId: true, actor: { select: { role: true } } },
  },
  farmerConfirmation_job: true,
  jobDowntime_job: {
    orderBy: { startedAt: "asc" },
    include: { approver: { select: { role: true } } },
  },
  fuelLog_job: { select: { id: true, cost: true, equipmentId: true } },
  breakdown_job: {
    where: { status: { not: "RESOLVED" } },
    select: { id: true },
  },
  invoiceLine_job: {
    include: { invoice: { select: { farmerId: true, issueKey: true } } },
  },
  operatorTimesheet_job: true,
} satisfies Prisma.JobInclude;
export type SourceJob = Prisma.JobGetPayload<{ include: typeof source }>;

function measuredTime(job: SourceJob, start: Date, end: Date) {
  let last = start;
  let elapsed = end.getTime() - start.getTime();
  let approved = new Prisma.Decimal(0);
  if (elapsed <= 0) conflict("Invalid job duration.");
  for (const stop of job.jobDowntime_job) {
    if (
      !stop.endedAt ||
      stop.startedAt < last ||
      stop.endedAt > end ||
      stop.endedAt <= stop.startedAt
    )
      conflict("Invalid or overlapping downtime.");
    const duration = stop.endedAt.getTime() - stop.startedAt.getTime();
    elapsed -= duration;
    last = stop.endedAt;
    if (!stop.billable || !stop.approvedEngineHours.isZero()) {
      if (
        stop.billable ||
        !stop.engineRunning ||
        !stop.approvedAt ||
        stop.approver?.role !== "OWNER" ||
        stop.approvedAt < stop.endedAt ||
        stop.approvedEngineHours.lt(0) ||
        stop.approvedEngineHours.mul(3600000).gt(duration)
      )
        conflict("Invalid downtime approval.");
      approved = approved.plus(stop.approvedEngineHours);
    }
  }
  const worked = new Prisma.Decimal(elapsed).div(3600000).toDecimalPlaces(4);
  return { approved, worked };
}

function verifyIdentity(job: SourceJob, input: CompletedJob) {
  const allocation = job.allocation,
    booking = allocation.booking;
  if (
    job.id !== input.jobId ||
    allocation.bookingId !== input.bookingId ||
    booking.field.farmerId !== input.farmerId ||
    allocation.equipmentId !== input.equipmentId ||
    allocation.operatorId !== input.operatorId ||
    (input.fieldId !== undefined && booking.fieldId !== input.fieldId) ||
    (input.serviceId !== undefined && booking.serviceId !== input.serviceId) ||
    (input.attachmentId !== undefined &&
      allocation.attachmentId !== input.attachmentId) ||
    (allocation.attachment && !allocation.attachment.isAttachment)
  )
    conflict("Usage does not match the assigned job.");
  const confirmation = job.farmerConfirmation_job;
  if (
    !confirmation ||
    confirmation.status !== "CONFIRMED" ||
    confirmation.method !== "ON_SCREEN_ACKNOWLEDGEMENT" ||
    confirmation.farmerId !== booking.field.farmerId ||
    (confirmation.acknowledgement?.trim().length ?? 0) < 5 ||
    (job.finishedAt && confirmation.confirmedAt < job.finishedAt)
  )
    conflict("Farmer acknowledgement is required.");
  if (
    !["COMPLETED", "AWAITING_CONFIRMATION"].includes(job.status) ||
    !["SCHEDULED", "IN_PROGRESS", "COMPLETED"].includes(booking.status) ||
    (allocation.status === "RELEASED" && booking.status !== "COMPLETED") ||
    job.breakdown_job.length
  )
    conflict("The job and allocation are not eligible for billing.");
  const event = job.jobStatusHistory_job[0];
  if (
    !event ||
    (event.actor.role !== "OWNER" &&
      !(
        event.actor.role === "OPERATOR" &&
        event.actorId === allocation.operator.userId
      ))
  )
    conflict("An authorized job transition is required.");
  return event.actorId;
}

export function verifyUsage(job: SourceJob, input: CompletedJob) {
  const actorId = verifyIdentity(job, input);
  const allocation = job.allocation,
    booking = allocation.booking;
  const { startedAt, finishedAt, startMeter, endMeter, actualArea } = job;
  const rate = booking.appliedRentalRate;
  if (rate === null || rate.lt(0))
    conflict("Missing or invalid agreed booking rate.");
  if (!startedAt || !finishedAt || !startMeter || !endMeter || !actualArea)
    conflict("Job dates, meters and actual acreage are required.");
  if (
    (input.actualStart &&
      Date.parse(input.actualStart) !== startedAt.getTime()) ||
    (input.actualEnd && Date.parse(input.actualEnd) !== finishedAt.getTime()) ||
    (input.completedAt &&
      (Date.parse(input.completedAt) < finishedAt.getTime() ||
        (job.completedAt &&
          Date.parse(input.completedAt) !== job.completedAt.getTime()))) ||
    !startMeter.eq(input.startMeter) ||
    !endMeter.eq(input.endMeter) ||
    !actualArea.eq(input.actualArea) ||
    !rate.eq(input.appliedRentalRate)
  )
    conflict("Submitted measurements or price differ from the job.");
  const { approved, worked } = measuredTime(job, startedAt, finishedAt);
  const totals = usage(
    startMeter.toFixed(),
    endMeter.toFixed(),
    approved.toFixed(),
    actualArea.toFixed(),
    rate.toFixed(),
    booking.service.unit,
  );
  const billable = new Prisma.Decimal(totals.billableHours);
  const metered = new Prisma.Decimal(totals.meteredHours);
  if (
    !approved.eq(input.nonBillableHours) ||
    !billable.eq(input.billableHours) ||
    (input.meteredHours !== undefined && !metered.eq(input.meteredHours)) ||
    (input.operatorWorkingHours !== undefined &&
      !worked.eq(input.operatorWorkingHours)) ||
    (job.operatorWorkingHours && !worked.eq(job.operatorWorkingHours)) ||
    (job.meteredHours && !metered.eq(job.meteredHours)) ||
    (job.billableHours && !billable.eq(job.billableHours)) ||
    (job.nonBillableEngineHours && !approved.eq(job.nonBillableEngineHours))
  )
    conflict("Verified usage or operator time differs from the job.");
  const fuel = job.fuelLog_job.reduce(
    (sum, f) => sum.plus(f.cost),
    new Prisma.Decimal(0),
  );
  const fuelIds = job.fuelLog_job.map((f) => f.id).sort();
  if (
    !fuel.eq(input.fuelCost) ||
    job.fuelLog_job.some((f) => f.equipmentId !== allocation.equipmentId) ||
    (input.fuelLogIds && [...input.fuelLogIds].sort().join() !== fuelIds.join())
  )
    conflict("Fuel records differ from the job.");
  const quantity = booking.service.unit === "HOUR" ? billable : actualArea;
  if (!quantity.gt(0))
    conflict(
      "Invoice lines require positive quantities. Review zero-hour usage.",
    );
  return {
    jobId: job.id,
    actorId,
    operatorId: allocation.operatorId,
    farmerId: booking.field.farmerId,
    equipmentId: allocation.equipmentId,
    startedAt,
    startMeter,
    endMeter,
    quantity,
    rate,
    worked,
    description: booking.service.name + " · " + booking.service.unit,
    evidence: {
      allocationId: allocation.id,
      bookingId: booking.id,
      farmerId: booking.field.farmerId,
      operatorId: allocation.operatorId,
      equipmentId: allocation.equipmentId,
      attachmentId: allocation.attachmentId,
      fieldId: booking.fieldId,
      serviceId: booking.serviceId,
      unit: booking.service.unit,
      rate: rate.toFixed(2),
      start: startMeter.toFixed(4),
      end: endMeter.toFixed(4),
      actualArea: actualArea.toFixed(4),
      approved: approved.toFixed(4),
      billable: billable.toFixed(4),
      worked: worked.toFixed(4),
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      completedAt: input.completedAt
        ? new Date(input.completedAt).toISOString()
        : null,
      fuelIds,
      fuelCost: fuel.toFixed(2),
    },
  };
}

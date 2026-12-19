import { Prisma, type JobStatus } from "@prisma/client";
import { z } from "zod";
import {
  completedJob,
  type Account,
  type AllocationInput,
} from "@agriflow/shared";
import { db } from "../../lib/db.js";
import type { JobAssignment, VerifiedUsage } from "../../lib/contracts.js";
import {
  audit,
  conflict,
  missing,
  unavailable,
} from "../farmers/operations.js";
import { usage, overlaps } from "./calculations.js";
import {
  startInput,
  pauseInput,
  finishInput,
  confirmInput,
  approvalInput,
  downtimeInput,
} from "./jobs.validation.js";

const include = {
  allocation: {
    include: {
      booking: {
        include: {
          field: { include: { farmer: true, village: true } },
          service: true,
        },
      },
      equipment: true,
      attachment: true,
      operator: { include: { user: true } },
    },
  },
  jobDowntime_job: true,
  jobPhoto_job: true,
  fuelLog_job: true,
  farmerConfirmation_job: true,
  jobStatusHistory_job: { orderBy: { createdAt: "asc" as const } },
  breakdown_job: true,
} satisfies Prisma.JobInclude;
export async function getJob(
  tx: Prisma.TransactionClient,
  jobId: string,
  actor: Account,
  lock = false,
) {
  const scope =
    actor.role === "OPERATOR"
      ? { allocation: { operator: { userId: actor.id } } }
      : {};
  if (!["OWNER", "DISPATCHER", "OPERATOR"].includes(actor.role))
    missing("Job not found.");
  if (
    !(await tx.job.findFirst({
      where: { id: jobId, ...scope },
      select: { id: true },
    }))
  )
    missing("Job not found.");
  if (lock)
    await tx.$queryRaw`SELECT id FROM "Job" WHERE id = ${jobId}::uuid FOR UPDATE`;
  const job = await tx.job.findFirst({
    where: { id: jobId, ...scope },
    include,
  });
  if (!job) missing("Job not found.");
  return job;
}
async function transition(
  tx: Prisma.TransactionClient,
  jobId: string,
  actor: Account,
  status: JobStatus,
) {
  await tx.job.update({ where: { id: jobId }, data: { status } });
  await tx.jobStatusHistory.create({
    data: { jobId, status, actorId: actor.id },
  });
  await audit(tx, actor.id, "Job", jobId, "job." + status.toLowerCase());
}
function executable(job: Awaited<ReturnType<typeof getJob>>) {
  if (job.allocation.status !== "ACTIVE")
    conflict("This allocation is no longer active. Contact the dispatcher.");
  if (
    job.breakdown_job.some((b) => b.status !== "RESOLVED") ||
    ["BREAKDOWN", "MAINTENANCE", "RETIRED"].includes(
      job.allocation.equipment.status,
    )
  )
    conflict("Resolve the equipment issue before continuing this job.");
}
export async function adjustment(tx: Prisma.TransactionClient, jobId: string) {
  const stops = await tx.jobDowntime.findMany({
    where: {
      jobId,
      billable: false,
      engineRunning: true,
      approvedAt: { not: null },
    },
  });
  return stops.reduce(
    (sum, stop) => sum.plus(stop.approvedEngineHours),
    new Prisma.Decimal(0),
  );
}
export async function proof(jobId: string, actor: Account) {
  const job = await getJob(db, jobId, actor);
  const adjustmentHours = await adjustment(db, jobId);
  const booking = job.allocation.booking;
  const totals =
    job.startMeter !== null &&
    job.endMeter !== null &&
    job.actualArea !== null &&
    booking.appliedRentalRate !== null
      ? usage(
          job.startMeter.toString(),
          job.endMeter.toString(),
          adjustmentHours.toString(),
          job.actualArea.toString(),
          booking.appliedRentalRate.toString(),
          booking.service.unit,
        )
      : null;
  // Explicit projection: never return password hashes, storage keys or private user records.
  return {
    id: job.id,
    status: job.status,
    farmerId: booking.field.farmerId,
    farmer: booking.field.farmer.name,
    farmerPhone: booking.field.farmer.phone,
    field: booking.field.name,
    village: booking.field.village.name,
    bookingId: booking.id,
    equipmentId: job.allocation.equipmentId,
    equipment: job.allocation.equipment.name,
    attachment: job.allocation.attachment?.name,
    service: booking.service.name,
    rate: booking.appliedRentalRate?.toString(),
    rateUnit: booking.service.unit,
    scheduledStart: job.allocation.scheduledStart,
    scheduledEnd: job.allocation.scheduledEnd,
    estimatedArea: booking.estimatedArea.toString(),
    startMeter: job.startMeter?.toString(),
    endMeter: job.endMeter?.toString(),
    actualArea: job.actualArea?.toString(),
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    downtime: job.jobDowntime_job,
    photos: job.jobPhoto_job.map((p) => ({
      id: p.id,
      url: "/api/v1/jobs/" + job.id + "/photos/" + p.id,
    })),
    fuel: job.fuelLog_job.map((f) => ({
      id: f.id,
      liters: f.liters.toString(),
      cost: f.cost.toString(),
      filledAt: f.filledAt,
    })),
    confirmation: job.farmerConfirmation_job
      ? {
          status: job.farmerConfirmation_job.status,
          method: job.farmerConfirmation_job.method,
          confirmedAt: job.farmerConfirmation_job.confirmedAt,
          acknowledgement: job.farmerConfirmation_job.acknowledgement,
          disputeReason: job.farmerConfirmation_job.disputeReason,
        }
      : null,
    timeline: job.jobStatusHistory_job.map((h) => ({
      title: h.status,
      time: h.createdAt.toISOString(),
    })),
    totals,
    integration: {
      finance: Boolean(ports.verifiedUsage),
      bookingCompletion: Boolean(ports.completeBooking),
    },
  };
}
export async function execute(
  jobId: string,
  actor: Account,
  action:
    | "start"
    | "pause"
    | "resume"
    | "finish"
    | "confirm"
    | "dispute"
    | "resolve"
    | "approve-downtime"
    | "downtime"
    | "complete",
  body: unknown,
) {
  if (!["OWNER", "OPERATOR"].includes(actor.role)) missing("Job not found.");
  return db.$transaction(
    async (tx) => {
      const job = await getJob(tx, jobId, actor, true);
      const now = new Date();
      const booking = job.allocation.booking;
      if (action === "start") {
        const input = startInput.parse(body);
        if (
          job.status === "IN_PROGRESS" &&
          job.startMeter?.eq(input.startMeter)
        )
          return { id: job.id, status: job.status };
        if (job.status !== "ASSIGNED")
          conflict("Only assigned jobs can start.");
        executable(job);
        if (
          new Prisma.Decimal(input.startMeter).lt(
            job.allocation.equipment.engineHours,
          )
        )
          conflict("Start meter is below the known machine reading.");
        await tx.job.update({
          where: { id: jobId },
          data: { startMeter: input.startMeter, startedAt: now },
        });
        await transition(tx, jobId, actor, "IN_PROGRESS");
      } else if (action === "pause") {
        const input = pauseInput.parse(body);
        if (job.status !== "IN_PROGRESS")
          conflict("Only active jobs can pause.");
        if (job.jobDowntime_job.some((d) => !d.endedAt))
          conflict("A downtime session is already open.");
        const stop = await tx.jobDowntime.create({
          data: {
            jobId,
            startedAt: now,
            reason: input.reason + (input.notes ? ": " + input.notes : ""),
            billable: true,
            engineRunning: input.engineRunning,
          },
        });
        await audit(tx, actor.id, "JobDowntime", stop.id, "downtime.recorded", {
          engineRunning: input.engineRunning,
        });
        await transition(tx, jobId, actor, "PAUSED");
      } else if (action === "resume") {
        z.strictObject({}).parse(body);
        if (job.status !== "PAUSED") conflict("Only paused jobs can resume.");
        executable(job);
        await tx.jobDowntime.updateMany({
          where: { jobId, endedAt: null },
          data: { endedAt: now },
        });
        await transition(tx, jobId, actor, "IN_PROGRESS");
      } else if (action === "downtime") {
        const input = downtimeInput.parse(body);
        if (job.status !== "IN_PROGRESS" || !job.startedAt)
          conflict("Record downtime while work is active.");
        const start = new Date(input.startedAt),
          end = new Date(input.endedAt);
        if (
          start < job.startedAt ||
          end > now ||
          overlaps(start, end, job.jobDowntime_job)
        )
          conflict(
            "Downtime must be within this job and must not overlap another interval.",
          );
        const stop = await tx.jobDowntime.create({
          data: {
            jobId,
            startedAt: start,
            endedAt: end,
            reason: input.reason,
            billable: true,
            engineRunning: input.engineRunning,
          },
        });
        await audit(tx, actor.id, "JobDowntime", stop.id, "downtime.recorded", {
          engineRunning: input.engineRunning,
        });
      } else if (action === "approve-downtime") {
        if (actor.role !== "OWNER")
          conflict("Only the owner can approve an engine-hour adjustment.");
        if (
          !["IN_PROGRESS", "PAUSED", "AWAITING_CONFIRMATION"].includes(
            job.status,
          ) ||
          job.farmerConfirmation_job?.status === "CONFIRMED"
        )
          conflict("Approve adjustments before farmer confirmation.");
        const input = approvalInput.parse(body);
        const stop = job.jobDowntime_job.find((d) => d.id === input.downtimeId);
        if (!stop?.endedAt) conflict("Select a finished downtime session.");
        if (!stop.engineRunning)
          conflict("Engine-off downtime cannot reduce meter usage.");
        const hours = new Prisma.Decimal(input.engineHours);
        if (
          hours.gt(
            new Prisma.Decimal(
              stop.endedAt.getTime() - stop.startedAt.getTime(),
            ).div(3600000),
          )
        )
          conflict("Engine adjustment exceeds downtime duration.");
        await tx.jobDowntime.update({
          where: { id: stop.id },
          data: {
            billable: false,
            approvedEngineHours: input.engineHours,
            approvedAt: now,
            approvedById: actor.id,
            approvalReason: input.reason,
          },
        });
        await audit(tx, actor.id, "JobDowntime", stop.id, "downtime.approved", {
          engineHours: input.engineHours,
          reason: input.reason,
        });
        if (
          job.endMeter &&
          job.startMeter &&
          (await adjustment(tx, jobId)).gt(job.endMeter.minus(job.startMeter))
        )
          conflict("Total adjustments exceed metered usage.");
      } else if (action === "finish") {
        const input = finishInput.parse(body);
        if (
          job.status !== "IN_PROGRESS" ||
          !job.startedAt ||
          job.startMeter === null
        )
          conflict("Only active work can finish.");
        executable(job);
        if (now <= job.startedAt || job.jobDowntime_job.some((d) => !d.endedAt))
          conflict("Close downtime and check job times before finishing.");
        if (!job.jobPhoto_job.length)
          conflict("Upload a finished field photo before finishing.");
        if (booking.appliedRentalRate === null)
          conflict("Booking has no agreed rate snapshot.");
        usage(
          job.startMeter.toString(),
          input.endMeter,
          (await adjustment(tx, jobId)).toString(),
          input.actualArea,
          booking.appliedRentalRate.toString(),
          booking.service.unit,
        );
        await tx.job.update({
          where: { id: jobId },
          data: {
            endMeter: input.endMeter,
            actualArea: input.actualArea,
            finishedAt: now,
          },
        });
        await transition(tx, jobId, actor, "AWAITING_CONFIRMATION");
      } else if (action === "confirm") {
        const input = confirmInput.parse(body);
        if (job.status !== "AWAITING_CONFIRMATION")
          conflict("Finish work before farmer review.");
        if (input.farmerId !== booking.field.farmerId)
          conflict("Confirmation must identify the booked farmer.");
        if (job.farmerConfirmation_job?.status === "DISPUTED")
          conflict("The owner must resolve this dispute before confirmation.");
        if (job.farmerConfirmation_job?.status !== "CONFIRMED") {
          await tx.farmerConfirmation.upsert({
            where: { jobId },
            create: {
              jobId,
              confirmedAt: now,
              method: "ON_SCREEN_ACKNOWLEDGEMENT",
              status: "CONFIRMED",
              farmerId: input.farmerId,
              acknowledgement: input.acknowledgement,
            },
            update: {
              confirmedAt: now,
              method: "ON_SCREEN_ACKNOWLEDGEMENT",
              status: "CONFIRMED",
              farmerId: input.farmerId,
              acknowledgement: input.acknowledgement,
            },
          });
          await audit(tx, actor.id, "Job", jobId, "farmer.confirmed", input);
        }
      } else if (action === "dispute" || action === "resolve") {
        const input = z
          .strictObject({ reason: z.string().trim().min(5).max(500) })
          .parse(body);
        if (job.status !== "AWAITING_CONFIRMATION")
          conflict(
            "Only work awaiting confirmation can be disputed or resolved.",
          );
        if (action === "resolve") {
          if (
            actor.role !== "OWNER" ||
            job.farmerConfirmation_job?.status !== "DISPUTED"
          )
            conflict("Only the owner can resolve a recorded dispute.");
          await tx.farmerConfirmation.update({
            where: { jobId },
            data: {
              status: "RESOLVED",
              resolvedAt: now,
              resolvedById: actor.id,
              resolutionReason: input.reason,
            },
          });
        } else
          await tx.farmerConfirmation.upsert({
            where: { jobId },
            create: {
              jobId,
              method: "ON_SCREEN",
              status: "DISPUTED",
              disputeReason: input.reason,
              farmerId: booking.field.farmerId,
              confirmedAt: now,
            },
            update: { status: "DISPUTED", disputeReason: input.reason },
          });
        await audit(
          tx,
          actor.id,
          "Job",
          jobId,
          "farmer." + (action === "resolve" ? "dispute_resolved" : "disputed"),
          input,
        );
      } else {
        z.strictObject({}).parse(body);
        if (job.status === "COMPLETED")
          return { id: job.id, status: job.status };
        executable(job);
        if (
          job.status !== "AWAITING_CONFIRMATION" ||
          job.farmerConfirmation_job?.status !== "CONFIRMED" ||
          job.farmerConfirmation_job.method !== "ON_SCREEN_ACKNOWLEDGEMENT"
        )
          conflict(
            "Farmer acknowledgement is required; disputed work cannot complete.",
          );
        if (!ports.verifiedUsage || !ports.completeBooking)
          unavailable(
            "Completion is waiting for Member 1 booking and Member 3 verified-usage services. No completion was recorded.",
          );
        if (
          job.startMeter === null ||
          job.endMeter === null ||
          job.actualArea === null ||
          booking.appliedRentalRate === null
        )
          conflict("Work measurements and agreed rate are required.");
        const totals = usage(
          job.startMeter.toString(),
          job.endMeter.toString(),
          (await adjustment(tx, jobId)).toString(),
          job.actualArea.toString(),
          booking.appliedRentalRate.toString(),
          booking.service.unit,
        );
        const dto = completedJob.parse({
          jobId,
          fieldId: booking.fieldId,
          serviceId: booking.serviceId,
          attachmentId: job.allocation.attachmentId ?? undefined,
          actualStart: job.startedAt?.toISOString(),
          actualEnd: job.finishedAt?.toISOString(),
          completedAt: now.toISOString(),
          meteredHours: totals.meteredHours,
          operatorWorkingHours: new Prisma.Decimal(job.finishedAt!.getTime() - job.startedAt!.getTime())
            .minus(job.jobDowntime_job.reduce((sum,d) => sum + (d.endedAt ? d.endedAt.getTime() - d.startedAt.getTime() : 0),0)).div(3600000).toFixed(4),
          fuelLogIds: job.fuelLog_job.map((f) => f.id),
          bookingId: booking.id,
          farmerId: booking.field.farmerId,
          equipmentId: job.allocation.equipmentId,
          operatorId: job.allocation.operatorId,
          actualArea: job.actualArea.toString(),
          startMeter: job.startMeter.toString(),
          endMeter: job.endMeter.toString(),
          nonBillableHours: totals.nonBillableHours,
          billableHours: totals.billableHours,
          fuelCost: job.fuelLog_job
            .reduce((s, f) => s.plus(f.cost), new Prisma.Decimal(0))
            .toFixed(2),
          farmerConfirmation: true,
          appliedRentalRate: booking.appliedRentalRate.toFixed(2),
        });
        await transition(tx, jobId, actor, "COMPLETED");
        await ports.completeBooking(booking.id, actor, tx);
        await ports.verifiedUsage.record(dto, tx);
        await tx.job.update({
          where: { id: jobId },
          data: {
            completedAt: now,
            meteredHours: totals.meteredHours,
            nonBillableEngineHours: totals.nonBillableHours,
            billableHours: totals.billableHours,
            operatorWorkingHours: dto.operatorWorkingHours,
            verifiedUsage: dto,
            usageRecordedAt: now,
          },
        });
        await suggestFollowUp(tx, job, actor);
        await audit(
          tx,
          actor.id,
          "Job",
          jobId,
          "job.verified_usage_recorded",
          dto,
        );
      }
      return {
        id: jobId,
        status: (await tx.job.findUniqueOrThrow({ where: { id: jobId } }))
          .status,
      };
    },
    { isolationLevel: "Serializable" },
  );
}
export const ports: {
  verifiedUsage?: VerifiedUsage;
  completeBooking?: (
    bookingId: string,
    actor: Account,
    tx: Prisma.TransactionClient,
  ) => Promise<void>;
} = {};
export const jobAssignment: JobAssignment = {
  async assign(input: AllocationInput, tx) {
    const allocation = await tx.resourceAllocation.findFirst({
      where: {
        bookingId: input.bookingId,
        status: "ACTIVE",
        equipmentId: input.equipmentId,
        attachmentId: input.attachmentId ?? null,
        operatorId: input.operatorId,
        scheduledStart: new Date(input.scheduledStart),
        scheduledEnd: new Date(input.scheduledEnd),
      },
    });
    if (!allocation) conflict("Matching active allocation is required.");
    const existing = await tx.job.findFirst({
      where: { allocation: { bookingId: input.bookingId } },
    });
    if (existing) {
      if (existing.allocationId !== allocation.id) {
        if (existing.status !== "ASSIGNED")
          conflict("Started jobs cannot be reassigned.");
        await tx.job.update({
          where: { id: existing.id },
          data: { allocationId: allocation.id },
        });
      }
      return { jobId: existing.id };
    }
    const job = await tx.job.create({ data: { allocationId: allocation.id } });
    return { jobId: job.id };
  },
};

export async function suggestFollowUp(
  tx: Prisma.TransactionClient,
  job: Awaited<ReturnType<typeof getJob>>,
  actor: Account,
) {
  const booking = job.allocation.booking;
  if (!booking.service.followUpServiceId || !job.actualArea) return null;
  const farmer = booking.field.farmer;
  return tx.enquiry.upsert({
    where: { sourceJobId: job.id },
    update: {},
    create: {
      sourceJobId: job.id,
      farmerId: farmer.id,
      fieldId: booking.fieldId,
      villageId: booking.field.villageId,
      serviceId: booking.service.followUpServiceId,
      contactName: farmer.name,
      phone: farmer.phone,
      source: "CALL",
      receivedAt: new Date(),
      capturedById: actor.id,
      originalArea: job.actualArea,
      originalUnit: "ACRE",
      notes:
        "Suggested harvest follow-up. Consent and scheduling required; availability is not promised.",
    },
  });
}

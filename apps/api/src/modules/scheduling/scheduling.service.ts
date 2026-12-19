import { Prisma } from "@prisma/client";
import type {
  Account,
  AllocationInput,
  BreakdownDisruptionInput,
  JobCompletedEventInput,
  OperatorAvailabilityInput,
  OperatorUnavailabilityInput,
  ScheduleRecommendation,
  Unavailable,
} from "@agriflow/shared";
import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
import type { AllocationDisruption, JobAssignment } from "../../lib/contracts.js";
import { notifyRoles } from "../notifications/notifications.service.js";
import {
  calculateQueueScore,
  loadQueueWeights,
  recalculateQueue,
} from "../bookings/queue-engine.js";
import {
  addMinutesDate,
  buildTravelLookup,
  checkAllocationConflicts,
  getTravelMinutes,
  hasMatchingShift,
  intervalsOverlap,
  isOperatorUnavailable,
  scoreCombination,
} from "./scheduling-engine.js";

const UNAVAILABLE_EQUIPMENT_STATUSES = ["BREAKDOWN", "MAINTENANCE", "RETIRED"];
const DEFAULT_TRAVEL_BUFFER_MIN = 30;

async function getDefaultTravelMinutes(tx: Prisma.TransactionClient) {
  const setting = await tx.systemSetting.findUnique({
    where: { key: "schedule.defaultTravelMinutes" },
  });
  const val = Number(setting?.value ?? DEFAULT_TRAVEL_BUFFER_MIN);
  return Number.isFinite(val) && val >= 0 ? val : DEFAULT_TRAVEL_BUFFER_MIN;
}

/**
 * Default JobAssignment port implementation (Member 1 → Member 2 boundary).
 * Creates exactly one Job inside the caller's transaction linked to the active allocation.
 */
export const jobAssignmentAdapter: JobAssignment = {
  async assign(input: AllocationInput, tx: Prisma.TransactionClient) {
    const allocation = await tx.resourceAllocation.findFirst({
      where: {
        bookingId: input.bookingId,
        equipmentId: input.equipmentId,
        operatorId: input.operatorId,
        status: "ACTIVE",
      },
      include: { job_allocation: { select: { id: true } } },
    });
    if (!allocation) {
      throw new HttpError(
        409,
        "ALLOCATION_MISSING",
        "No active resource allocation found for job assignment.",
      );
    }
    if (allocation.job_allocation) {
      return { jobId: allocation.job_allocation.id };
    }
    const job = await tx.job.create({
      data: {
        allocationId: allocation.id,
        status: "ASSIGNED",
      },
      select: { id: true },
    });
    return { jobId: job.id };
  },
};

export const listschedule: Read = async () =>
  (
    await db.resourceAllocation.findMany({
      where: { status: "ACTIVE" },
      include: {
        operator: { include: { user: true } },
        equipment: true,
        attachment: true,
        booking: {
          include: {
            service: true,
            field: { include: { farmer: true, village: true } },
          },
        },
      },
      orderBy: { scheduledStart: "asc" },
    })
  ).map((a) =>
    row(a, a.equipment.name, a.status, {
      Machine: a.equipment.name,
      Attachment: a.attachment?.name,
      Operator: a.operator.user.name,
      Farmer: a.booking.field.farmer.name,
      Village: a.booking.field.village.name,
      Service: a.booking.service.name,
      Start: a.scheduledStart.toISOString(),
      End: a.scheduledEnd.toISOString(),
    }),
  );

export const listoperators: Read = async () =>
  (
    await db.operatorAvailability.findMany({
      include: { operator: { include: { user: true } } },
      orderBy: { startsAt: "asc" },
    })
  ).map((a) =>
    row(a, a.operator.user.name, a.available ? "AVAILABLE" : "OFF", {
      Operator: a.operator.user.name,
      Start: a.startsAt.toISOString(),
      End: a.endsAt.toISOString(),
      Availability: a.available ? "Available" : "Off",
    }),
  );

export async function getScheduleBoard() {
  const [
    allocations,
    machines,
    attachments,
    operators,
    availability,
    travelTimes,
    pendingBookings,
    rescheduleEvents,
  ] = await Promise.all([
    db.resourceAllocation.findMany({
      where: { status: "ACTIVE" },
      include: {
        equipment: { include: { type: true } },
        attachment: true,
        operator: { include: { user: { select: { name: true, email: true } } } },
        job_allocation: { select: { id: true, status: true } },
        booking: {
          include: {
            service: true,
            field: { include: { farmer: true, village: true, crop: true } },
            queueEntry_booking: true,
          },
        },
      },
      orderBy: { scheduledStart: "asc" },
    }),
    db.equipment.findMany({
      where: { isAttachment: false },
      include: {
        type: true,
        equipmentCompatibility_machine: { select: { attachmentId: true } },
      },
      orderBy: { name: "asc" },
    }),
    db.equipment.findMany({
      where: { isAttachment: true },
      include: { type: true },
      orderBy: { name: "asc" },
    }),
    db.operator.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, active: true } },
      },
      orderBy: { user: { name: "asc" } },
    }),
    db.operatorAvailability.findMany({
      include: { operator: { include: { user: { select: { name: true } } } } },
      orderBy: { startsAt: "asc" },
    }),
    db.villageTravelTime.findMany({
      include: { origin: true, destination: true },
    }),
    db.booking.findMany({
      where: { status: { in: ["QUEUED", "RESCHEDULE_REQUIRED"] } },
      include: {
        service: true,
        field: { include: { farmer: true, village: true, crop: true } },
        queueEntry_booking: true,
      },
      orderBy: { requestedDate: "asc" },
    }),
    db.rescheduleEvent.findMany({
      include: {
        booking: { include: { field: { include: { farmer: true } } } },
        actor: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  const conflictWarnings: Array<{
    allocationId: string;
    message: string;
  }> = [];
  const travelLookup = buildTravelLookup(travelTimes);
  const flat = allocations.map((a) => ({
    id: a.id,
    equipmentId: a.equipmentId,
    attachmentId: a.attachmentId,
    operatorId: a.operatorId,
    scheduledStart: a.scheduledStart,
    scheduledEnd: a.scheduledEnd,
    villageId: a.booking.field.villageId,
  }));

  for (const a of allocations) {
    if (UNAVAILABLE_EQUIPMENT_STATUSES.includes(a.equipment.status)) {
      conflictWarnings.push({
        allocationId: a.id,
        message: `${a.equipment.name} is ${a.equipment.status} while assigned to ${a.booking.field.farmer.name}.`,
      });
    }
    const opBlocks = availability.filter((b) => b.operatorId === a.operatorId);
    if (isOperatorUnavailable(a.scheduledStart, a.scheduledEnd, opBlocks)) {
      conflictWarnings.push({
        allocationId: a.id,
        message: `${a.operator.user.name} is marked unavailable during ${a.booking.field.farmer.name}'s slot.`,
      });
    }
    const overlaps = checkAllocationConflicts({
      start: a.scheduledStart,
      end: a.scheduledEnd,
      machineId: a.equipmentId,
      attachmentId: a.attachmentId,
      operatorId: a.operatorId,
      targetVillageId: a.booking.field.villageId,
      activeAllocations: flat,
      travelLookup,
      defaultTravelMinutes: DEFAULT_TRAVEL_BUFFER_MIN,
      ignoreAllocationId: a.id,
    });
    for (const c of overlaps) {
      if (c.kind === "TRAVEL_BUFFER") {
        conflictWarnings.push({ allocationId: a.id, message: c.message });
      }
    }
  }

  return {
    allocations: allocations.map((a) => ({
      id: a.id,
      bookingId: a.bookingId,
      status: a.status,
      machineId: a.equipmentId,
      machineName: a.equipment.name,
      attachmentId: a.attachmentId,
      attachmentName: a.attachment?.name ?? null,
      operatorId: a.operatorId,
      operatorName: a.operator.user.name,
      farmerName: a.booking.field.farmer.name,
      fieldName: a.booking.field.name,
      villageName: a.booking.field.village.name,
      serviceName: a.booking.service.name,
      cropName: a.booking.field.crop.name,
      scheduledStart: a.scheduledStart.toISOString(),
      scheduledEnd: a.scheduledEnd.toISOString(),
      jobId: a.job_allocation?.id ?? null,
      jobStatus: a.job_allocation?.status ?? null,
    })),
    machines: machines.map((m) => ({
      id: m.id,
      name: m.name,
      registration: m.registration,
      type: m.type.name,
      serviceId: m.type.serviceId,
      status: m.status,
      engineHours: m.engineHours.toString(),
      compatibleAttachmentIds: m.equipmentCompatibility_machine.map(
        (c) => c.attachmentId,
      ),
    })),
    attachments: attachments.map((att) => ({
      id: att.id,
      name: att.name,
      registration: att.registration,
      type: att.type.name,
      status: att.status,
    })),
    operators: operators.map((o) => ({
      id: o.id,
      userId: o.userId,
      name: o.user.name,
      email: o.user.email,
      active: o.user.active,
      hourlyWage: o.hourlyWage.toString(),
      activeAllocations: allocations.filter((a) => a.operatorId === o.id)
        .length,
    })),
    availability: availability.map((b) => ({
      id: b.id,
      operatorId: b.operatorId,
      operatorName: b.operator.user.name,
      startsAt: b.startsAt.toISOString(),
      endsAt: b.endsAt.toISOString(),
      available: b.available,
    })),
    travelTimes: travelTimes.map((t) => ({
      id: t.id,
      origin: t.origin.name,
      destination: t.destination.name,
      minutes: t.minutes,
    })),
    pendingBookings: pendingBookings.map((b) => ({
      id: b.id,
      farmerName: b.field.farmer.name,
      fieldName: b.field.name,
      villageName: b.field.village.name,
      serviceId: b.serviceId,
      serviceName: b.service.name,
      status: b.status,
      requestedDate: b.requestedDate.toISOString(),
      estimatedDuration: b.estimatedDuration.toString(),
      priority: b.queueEntry_booking?.priority ?? 0,
      weatherReady: b.queueEntry_booking?.weatherReady ?? true,
    })),
    conflictWarnings,
    rescheduleEvents: rescheduleEvents.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      farmerName: r.booking.field.farmer.name,
      previousStart: r.previousStart.toISOString(),
      newStart: r.newStart?.toISOString() ?? null,
      reason: r.reason,
      actor: r.actor.name,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

/**
 * Generates ranked, explainable resource allocation recommendations
 * respecting machine/attachment compatibility, operator availability,
 * exact time-conflict prevention, village travel buffers, and AgriQueue priority.
 */
export async function recommendAllocations(params: {
  bookingIds?: string[];
  date?: string;
  maxPerBooking?: number;
}) {
  const maxPerBooking = params.maxPerBooking ?? 3;
  return db.$transaction(async (tx) => {
    const [weights, defaultTravelMinutes] = await Promise.all([
      loadQueueWeights(tx),
      getDefaultTravelMinutes(tx),
    ]);

    const bookings = await tx.booking.findMany({
      where: {
        status: { in: ["QUEUED", "RESCHEDULE_REQUIRED"] },
        ...(params.bookingIds?.length ? { id: { in: params.bookingIds } } : {}),
      },
      include: {
        service: true,
        field: { include: { farmer: true, village: true, crop: true } },
        queueEntry_booking: true,
        rescheduleEvent_booking: { take: 1 },
      },
    });

    const rankedBookings = bookings
      .map((b) => {
        const requestedAt = b.queueEntry_booking?.requestedAt ?? b.createdAt;
        const score = calculateQueueScore({
          requestedAt,
          requestedDate: b.requestedDate,
          urgency: b.queueEntry_booking?.urgency || 3,
          weatherReady: b.queueEntry_booking?.weatherReady ?? true,
          overridePriority: b.queueEntry_booking?.overrideReason
            ? b.queueEntry_booking.priority
            : null,
          overrideReason: b.queueEntry_booking?.overrideReason,
          weights,
          isRescheduled: b.rescheduleEvent_booking.length > 0,
        });
        return { booking: b, score };
      })
      .sort(
        (a, b) =>
          b.score.finalPriority - a.score.finalPriority ||
          Date.parse(
            (
              a.booking.queueEntry_booking?.requestedAt ?? a.booking.createdAt
            ).toISOString(),
          ) -
            Date.parse(
              (
                b.booking.queueEntry_booking?.requestedAt ?? b.booking.createdAt
              ).toISOString(),
            ),
      );

    const [machines, attachments, compat, operators, opBlocks, activeAllocs, travelRows] =
      await Promise.all([
        tx.equipment.findMany({
          where: {
            isAttachment: false,
            status: { notIn: ["BREAKDOWN", "MAINTENANCE", "RETIRED"] },
          },
          include: { type: true },
        }),
        tx.equipment.findMany({
          where: {
            isAttachment: true,
            status: { notIn: ["BREAKDOWN", "MAINTENANCE", "RETIRED"] },
          },
          include: { type: true },
        }),
        tx.equipmentCompatibility.findMany(),
        tx.operator.findMany({
          include: { user: { select: { name: true, active: true } } },
        }),
        tx.operatorAvailability.findMany(),
        tx.resourceAllocation.findMany({
          where: { status: "ACTIVE" },
          include: { booking: { include: { field: true } } },
        }),
        tx.villageTravelTime.findMany(),
      ]);

    const travelLookup = buildTravelLookup(travelRows);
    const virtualAllocations = activeAllocs.map((a) => ({
      id: a.id,
      equipmentId: a.equipmentId,
      attachmentId: a.attachmentId,
      operatorId: a.operatorId,
      scheduledStart: a.scheduledStart,
      scheduledEnd: a.scheduledEnd,
      villageId: a.booking.field.villageId,
    }));

    const recommendations: ScheduleRecommendation[] = [];
    const skipped: Array<{ bookingId: string; farmerName: string; reason: string }> =
      [];

    for (let idx = 0; idx < rankedBookings.length; idx++) {
      const { booking, score } = rankedBookings[idx];
      if (!(booking.queueEntry_booking?.weatherReady ?? true)) {
        skipped.push({
          bookingId: booking.id,
          farmerName: booking.field.farmer.name,
          reason: "Weather hold active for this field's crop threshold.",
        });
        continue;
      }

      const durationHours = Math.max(0.5, Number(booking.estimatedDuration));
      const durationMs = durationHours * 60 * 60 * 1000;
      const baseStart = params.date
        ? new Date(params.date)
        : new Date(booking.requestedDate);

      // Filter machines compatible with this booking's service
      let eligibleMachines = machines.filter(
        (m) => m.type.serviceId === booking.serviceId,
      );
      if (!eligibleMachines.length) {
        // Fallback to any non-attachment active machine only if no exact type link
        eligibleMachines = machines;
      }

      const requiresAttachment =
        booking.service.name.toLowerCase().includes("rotavator") ||
        (booking.reason?.toLowerCase().includes("attachment required") ?? false);

      const candidates: Array<{
        machineId: string;
        machineName: string;
        attachmentId: string | null;
        attachmentName: string | null;
        operatorId: string;
        operatorName: string;
        scheduledStart: Date;
        scheduledEnd: Date;
        travelBufferMinutes: number;
        comboScore: number;
        reasons: string[];
      }> = [];

      // Try preferred slot and shifts up to +12h in 60-min steps (respects working hours)
      const shiftOffsetsMinutes = [0, 60, 120, 180, 240, 360, 480, 720, 1440];

      for (const shiftMin of shiftOffsetsMinutes) {
        const start = addMinutesDate(baseStart, shiftMin);
        const end = new Date(start.getTime() + durationMs);

        for (const machine of eligibleMachines) {
          const compatibleAttachmentIds = compat
            .filter((c) => c.machineId === machine.id)
            .map((c) => c.attachmentId);
          const candidateAttachments: Array<(typeof attachments)[number] | null> =
            requiresAttachment
              ? attachments.filter((a) => compatibleAttachmentIds.includes(a.id))
              : [null];

          if (requiresAttachment && !candidateAttachments.length) continue;

          for (const attachment of candidateAttachments) {
            for (const operator of operators) {
              if (!operator.user.active) continue;
              const blocks = opBlocks.filter(
                (b) => b.operatorId === operator.id,
              );
              if (isOperatorUnavailable(start, end, blocks)) continue;

              const conflicts = checkAllocationConflicts({
                start,
                end,
                machineId: machine.id,
                attachmentId: attachment?.id ?? null,
                operatorId: operator.id,
                targetVillageId: booking.field.villageId,
                activeAllocations: virtualAllocations,
                travelLookup,
                defaultTravelMinutes,
              });
              if (conflicts.length > 0) continue;

              const nearbyAlloc = virtualAllocations
                .filter(
                  (a) =>
                    a.equipmentId === machine.id ||
                    a.operatorId === operator.id,
                )
                .sort(
                  (a, b) =>
                    Math.abs(a.scheduledEnd.getTime() - start.getTime()) -
                    Math.abs(b.scheduledEnd.getTime() - start.getTime()),
                )[0];
              const travelBufferMinutes = getTravelMinutes(
                travelLookup,
                nearbyAlloc?.villageId,
                booking.field.villageId,
                defaultTravelMinutes,
              );
              const workload = virtualAllocations.filter(
                (a) => a.operatorId === operator.id,
              ).length;
              const shiftMatch = hasMatchingShift(start, end, blocks);
              const comboScore = scoreCombination({
                travelBufferMinutes,
                engineHours: Number(machine.engineHours),
                operatorWorkloadCount: workload,
                hasExplicitShiftMatch: shiftMatch,
                startShiftMinutes: shiftMin,
              });

              const reasons = [
                `Machine ${machine.name} is ${machine.status} and matches ${booking.service.name}.`,
                attachment
                  ? `Attachment ${attachment.name} is compatible and free.`
                  : "No separate attachment conflict.",
                `Operator ${operator.user.name} is available with ${workload} active assignment(s).`,
                travelBufferMinutes > 0
                  ? `Travel buffer of ${travelBufferMinutes} min satisfied.`
                  : "Same village or fresh slot — no travel delay.",
                shiftMin === 0
                  ? "Exact requested time slot available."
                  : `Shifted +${Math.round(shiftMin / 60)}h to avoid conflict.`,
              ];

              candidates.push({
                machineId: machine.id,
                machineName: machine.name,
                attachmentId: attachment?.id ?? null,
                attachmentName: attachment?.name ?? null,
                operatorId: operator.id,
                operatorName: operator.user.name,
                scheduledStart: start,
                scheduledEnd: end,
                travelBufferMinutes,
                comboScore,
                reasons,
              });
            }
          }
        }
        // Stop once we have enough feasible options
        if (candidates.length >= maxPerBooking + 4) break;
      }

      if (!candidates.length) {
        skipped.push({
          bookingId: booking.id,
          farmerName: booking.field.farmer.name,
          reason:
            "No conflict-free machine, compatible attachment, and operator combination found in the next 24h window.",
        });
        continue;
      }

      candidates.sort((a, b) => b.comboScore - a.comboScore);
      const best = candidates[0];
      // Reserve tentatively in virtual list so subsequent queue recommendations don't collide
      virtualAllocations.push({
        id: `virtual-${booking.id}`,
        equipmentId: best.machineId,
        attachmentId: best.attachmentId,
        operatorId: best.operatorId,
        scheduledStart: best.scheduledStart,
        scheduledEnd: best.scheduledEnd,
        villageId: booking.field.villageId,
      });

      const alternatives = candidates
        .slice(1, maxPerBooking + 1)
        .filter(
          (c) =>
            c.machineId !== best.machineId ||
            c.operatorId !== best.operatorId ||
            c.scheduledStart.getTime() !== best.scheduledStart.getTime(),
        )
        .map((c) => ({
          machineId: c.machineId,
          machineName: c.machineName,
          attachmentId: c.attachmentId,
          attachmentName: c.attachmentName,
          operatorId: c.operatorId,
          operatorName: c.operatorName,
          scheduledStart: c.scheduledStart.toISOString(),
          scheduledEnd: c.scheduledEnd.toISOString(),
          travelBufferMinutes: c.travelBufferMinutes,
          score: c.comboScore,
          note: c.reasons[0] + " " + c.reasons[3],
        }));

      recommendations.push({
        bookingId: booking.id,
        farmerName: booking.field.farmer.name,
        fieldName: booking.field.name,
        villageName: booking.field.village.name,
        serviceName: booking.service.name,
        priorityScore: score.finalPriority,
        queuePosition: idx + 1,
        machineId: best.machineId,
        machineName: best.machineName,
        attachmentId: best.attachmentId,
        attachmentName: best.attachmentName,
        operatorId: best.operatorId,
        operatorName: best.operatorName,
        scheduledStart: best.scheduledStart.toISOString(),
        scheduledEnd: best.scheduledEnd.toISOString(),
        travelBufferMinutes: best.travelBufferMinutes,
        score: best.comboScore,
        reasons: best.reasons,
        alternatives,
      });
    }

    return { recommendations, skipped };
  });
}

/**
 * Confirms an allocation inside a Serializable PostgreSQL transaction.
 * Enforces every mandatory constraint AND relies on the database GiST exclusion
 * constraint on allocation_slot to prevent concurrent double-booking.
 */
export async function confirmAllocation(
  input: AllocationInput,
  actor: Account,
  jobPort: JobAssignment = jobAssignmentAdapter,
) {
  const start = new Date(input.scheduledStart);
  const end = new Date(input.scheduledEnd);
  if (!(start.getTime() < end.getTime())) {
    throw new HttpError(
      400,
      "INVALID_INTERVAL",
      "End time must be after start time.",
    );
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          const booking = await tx.booking.findUnique({
            where: { id: input.bookingId },
            include: {
              field: { include: { farmer: true, village: true } },
              service: true,
              resourceAllocation_booking: { where: { status: "ACTIVE" } },
            },
          });
          if (!booking) {
            throw new HttpError(404, "NOT_FOUND", "Booking not found.");
          }
          if (!["QUEUED", "RESCHEDULE_REQUIRED"].includes(booking.status)) {
            throw new HttpError(
              409,
              "INVALID_BOOKING_STATUS",
              `Booking must be QUEUED or RESCHEDULE_REQUIRED before allocation (current: ${booking.status}).`,
            );
          }
          if (booking.resourceAllocation_booking.length > 0) {
            throw new HttpError(
              409,
              "ALREADY_ALLOCATED",
              "Booking already has an active resource allocation.",
            );
          }

          const machine = await tx.equipment.findUnique({
            where: { id: input.equipmentId },
          });
          if (!machine || machine.isAttachment) {
            throw new HttpError(
              400,
              "INVALID_MACHINE",
              "Selected resource is not a valid primary machine.",
            );
          }
          if (UNAVAILABLE_EQUIPMENT_STATUSES.includes(machine.status)) {
            throw new HttpError(
              409,
              "MACHINE_UNAVAILABLE",
              `${machine.name} is currently ${machine.status} and cannot be scheduled.`,
            );
          }

          let attachmentName: string | null = null;
          if (input.attachmentId) {
            const attachment = await tx.equipment.findUnique({
              where: { id: input.attachmentId },
            });
            if (!attachment) {
              throw new HttpError(
                404,
                "NOT_FOUND",
                "Selected attachment not found.",
              );
            }
            if (UNAVAILABLE_EQUIPMENT_STATUSES.includes(attachment.status)) {
              throw new HttpError(
                409,
                "ATTACHMENT_UNAVAILABLE",
                `${attachment.name} is currently ${attachment.status} and cannot be scheduled.`,
              );
            }
            const compat = await tx.equipmentCompatibility.findUnique({
              where: {
                machineId_attachmentId: {
                  machineId: machine.id,
                  attachmentId: attachment.id,
                },
              },
            });
            if (!compat) {
              throw new HttpError(
                400,
                "INCOMPATIBLE_ATTACHMENT",
                `${attachment.name} is not compatible with ${machine.name}.`,
              );
            }
            attachmentName = attachment.name;
          }

          const operator = await tx.operator.findUnique({
            where: { id: input.operatorId },
            include: { user: true },
          });
          if (!operator || !operator.user.active) {
            throw new HttpError(
              400,
              "INVALID_OPERATOR",
              "Selected operator is missing or inactive.",
            );
          }

          const opBlocks = await tx.operatorAvailability.findMany({
            where: { operatorId: operator.id },
          });
          if (isOperatorUnavailable(start, end, opBlocks)) {
            throw new HttpError(
              409,
              "OPERATOR_UNAVAILABLE",
              `${operator.user.name} is marked unavailable during this time window.`,
            );
          }

          const [activeAllocs, travelRows, defaultTravelMinutes] =
            await Promise.all([
              tx.resourceAllocation.findMany({
                where: { status: "ACTIVE" },
                include: { booking: { include: { field: true } } },
              }),
              tx.villageTravelTime.findMany(),
              getDefaultTravelMinutes(tx),
            ]);

          const conflicts = checkAllocationConflicts({
            start,
            end,
            machineId: machine.id,
            attachmentId: input.attachmentId ?? null,
            operatorId: operator.id,
            targetVillageId: booking.field.villageId,
            activeAllocations: activeAllocs.map((a) => ({
              id: a.id,
              equipmentId: a.equipmentId,
              attachmentId: a.attachmentId,
              operatorId: a.operatorId,
              scheduledStart: a.scheduledStart,
              scheduledEnd: a.scheduledEnd,
              villageId: a.booking.field.villageId,
            })),
            travelLookup: buildTravelLookup(travelRows),
            defaultTravelMinutes,
          });
          if (conflicts.length > 0) {
            throw new HttpError(
              409,
              "SCHEDULING_CONFLICT",
              conflicts.map((c) => c.message).join(" "),
            );
          }

          const allocation = await tx.resourceAllocation.create({
            data: {
              bookingId: booking.id,
              equipmentId: machine.id,
              attachmentId: input.attachmentId,
              operatorId: operator.id,
              scheduledStart: start,
              scheduledEnd: end,
              status: "ACTIVE",
            },
          });

          const { jobId } = await jobPort.assign(input, tx);

          await tx.booking.update({
            where: { id: booking.id },
            data: { status: "SCHEDULED" },
          });
          await tx.bookingStatusHistory.create({
            data: {
              bookingId: booking.id,
              status: "SCHEDULED",
              actorId: actor.id,
              reason: `Scheduled ${machine.name}${attachmentName ? " + " + attachmentName : ""} with ${operator.user.name}`,
            },
          });

          await tx.equipment.updateMany({
            where: { id: machine.id, status: "AVAILABLE" },
            data: { status: "RESERVED" },
          });
          if (input.attachmentId) {
            await tx.equipment.updateMany({
              where: { id: input.attachmentId, status: "AVAILABLE" },
              data: { status: "RESERVED" },
            });
          }

          await tx.auditLog.create({
            data: {
              actorId: actor.id,
              action: "ALLOCATION_CONFIRMED",
              entity: "ResourceAllocation",
              entityId: allocation.id,
              reason: `Confirmed for booking ${booking.id}`,
              payload: {
                bookingId: booking.id,
                jobId,
                machineId: machine.id,
                attachmentId: input.attachmentId ?? null,
                operatorId: operator.id,
                scheduledStart: start.toISOString(),
                scheduledEnd: end.toISOString(),
              },
            },
          });

          await notifyRoles(
            tx,
            ["OWNER", "DISPATCHER"],
            "Booking scheduled",
            `${booking.field.farmer.name} · ${booking.service.name} assigned to ${machine.name} & ${operator.user.name} (${start.toISOString().slice(0, 16)}Z).`,
            [
              operator.userId,
              ...(booking.field.farmer.userId
                ? [booking.field.farmer.userId]
                : []),
            ],
          );

          return {
            allocationId: allocation.id,
            jobId,
            bookingId: booking.id,
            status: "SCHEDULED",
          };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (
        attempt === 0 &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      ) {
        continue;
      }
      throw error;
    }
  }
  throw new HttpError(409, "CONFLICT", "Concurrent scheduling conflict.");
}

export async function rejectRecommendation(
  input: {
    bookingId: string;
    equipmentId?: string;
    operatorId?: string;
    reason: string;
  },
  actor: Account,
) {
  const booking = await db.booking.findUnique({ where: { id: input.bookingId } });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      action: "RECOMMENDATION_REJECTED",
      entity: "Booking",
      entityId: input.bookingId,
      reason: input.reason,
      payload: {
        equipmentId: input.equipmentId ?? null,
        operatorId: input.operatorId ?? null,
      },
    },
  });
  return { bookingId: input.bookingId, rejected: true };
}

export async function setOperatorAvailability(
  input: OperatorAvailabilityInput,
  actor: Account,
) {
  const operator = await db.operator.findUnique({
    where: { id: input.operatorId },
    include: { user: true },
  });
  if (!operator) throw new HttpError(404, "NOT_FOUND", "Operator not found.");

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);

  const created = await db.operatorAvailability.create({
    data: {
      operatorId: operator.id,
      startsAt,
      endsAt,
      available: input.available,
    },
  });

  await db.auditLog.create({
    data: {
      actorId: actor.id,
      action: input.available ? "OPERATOR_SHIFT_ADDED" : "OPERATOR_LEAVE_ADDED",
      entity: "OperatorAvailability",
      entityId: created.id,
      reason: input.reason ?? (input.available ? "Shift set" : "Marked off"),
      payload: {
        operatorId: operator.id,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        available: input.available,
      },
    },
  });

  return { id: created.id, available: created.available };
}

/**
 * Handles OPERATOR_UNAVAILABLE disruption:
 * Marks operator unavailable, finds affected allocations and recommends eligible replacements.
 * Requires dispatcher confirmation to reassign.
 */
export async function handleOperatorUnavailability(
  input: OperatorUnavailabilityInput,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const operator = await tx.operator.findUnique({
      where: { id: input.operatorId },
      include: { user: true },
    });
    if (!operator) throw new HttpError(404, "NOT_FOUND", "Operator not found.");

    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);

    // Idempotency guard for repeated event delivery
    const existing = await tx.operatorAvailability.findFirst({
      where: {
        operatorId: operator.id,
        startsAt: startTime,
        endsAt: endTime,
        available: false,
      },
    });
    const availabilityBlock =
      existing ??
      (await tx.operatorAvailability.create({
        data: {
          operatorId: operator.id,
          startsAt: startTime,
          endsAt: endTime,
          available: false,
        },
      }));

    const activeAllocs = await tx.resourceAllocation.findMany({
      where: { status: "ACTIVE" },
      include: {
        equipment: true,
        operator: { include: { user: true } },
        booking: { include: { field: { include: { farmer: true, village: true } } } },
      },
    });

    const affected = activeAllocs.filter(
      (a) =>
        a.operatorId === operator.id &&
        intervalsOverlap(startTime, endTime, a.scheduledStart, a.scheduledEnd),
    );

    const [allOperators, allBlocks, travelRows, defaultTravelMinutes] =
      await Promise.all([
        tx.operator.findMany({
          where: { id: { not: operator.id } },
          include: { user: { select: { name: true, active: true } } },
        }),
        tx.operatorAvailability.findMany(),
        tx.villageTravelTime.findMany(),
        getDefaultTravelMinutes(tx),
      ]);
    const travelLookup = buildTravelLookup(travelRows);
    const flatAllocs = activeAllocs.map((a) => ({
      id: a.id,
      equipmentId: a.equipmentId,
      attachmentId: a.attachmentId,
      operatorId: a.operatorId,
      scheduledStart: a.scheduledStart,
      scheduledEnd: a.scheduledEnd,
      villageId: a.booking.field.villageId,
    }));

    const suggestions = affected.map((alloc) => {
      const replacements = allOperators
        .filter((cand) => {
          if (!cand.user.active) return false;
          const blocks = allBlocks.filter((b) => b.operatorId === cand.id);
          if (
            isOperatorUnavailable(alloc.scheduledStart, alloc.scheduledEnd, blocks)
          ) {
            return false;
          }
          const conflicts = checkAllocationConflicts({
            start: alloc.scheduledStart,
            end: alloc.scheduledEnd,
            machineId: alloc.equipmentId,
            attachmentId: alloc.attachmentId,
            operatorId: cand.id,
            targetVillageId: alloc.booking.field.villageId,
            activeAllocations: flatAllocs,
            travelLookup,
            defaultTravelMinutes,
            ignoreAllocationId: alloc.id,
          });
          return conflicts.length === 0;
        })
        .map((cand) => ({
          operatorId: cand.id,
          operatorName: cand.user.name,
        }));

      return {
        allocationId: alloc.id,
        bookingId: alloc.bookingId,
        farmerName: alloc.booking.field.farmer.name,
        villageName: alloc.booking.field.village.name,
        machineName: alloc.equipment.name,
        scheduledStart: alloc.scheduledStart.toISOString(),
        scheduledEnd: alloc.scheduledEnd.toISOString(),
        replacements,
      };
    });

    if (!existing) {
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "OPERATOR_UNAVAILABLE",
          entity: "OperatorAvailability",
          entityId: availabilityBlock.id,
          reason: input.reason,
          payload: {
            operatorId: operator.id,
            affectedAllocationIds: affected.map((a) => a.id),
          },
        },
      });
      await notifyRoles(
        tx,
        ["OWNER", "DISPATCHER"],
        "Operator unavailability alert",
        `${operator.user.name} unavailable (${startTime.toISOString().slice(0, 16)}Z–${endTime.toISOString().slice(0, 16)}Z). ${affected.length} allocation(s) need reassignment.`,
        [operator.userId],
      );
    }

    return {
      availabilityId: availabilityBlock.id,
      duplicate: Boolean(existing),
      affected: suggestions,
    };
  });
}

export async function reassignOperator(
  allocationId: string,
  newOperatorId: string,
  reason: string,
  actor: Account,
) {
  return db.$transaction(
    async (tx) => {
      const alloc = await tx.resourceAllocation.findUnique({
        where: { id: allocationId },
        include: {
          operator: { include: { user: true } },
          booking: { include: { field: { include: { farmer: true } } } },
        },
      });
      if (!alloc || alloc.status !== "ACTIVE") {
        throw new HttpError(
          404,
          "NOT_FOUND",
          "Active allocation not found.",
        );
      }

      const nextOp = await tx.operator.findUnique({
        where: { id: newOperatorId },
        include: { user: true },
      });
      if (!nextOp || !nextOp.user.active) {
        throw new HttpError(400, "INVALID_OPERATOR", "Replacement operator invalid.");
      }

      const [blocks, activeAllocs, travelRows, defaultTravelMinutes] =
        await Promise.all([
          tx.operatorAvailability.findMany({
            where: { operatorId: nextOp.id },
          }),
          tx.resourceAllocation.findMany({
            where: { status: "ACTIVE" },
            include: { booking: { include: { field: true } } },
          }),
          tx.villageTravelTime.findMany(),
          getDefaultTravelMinutes(tx),
        ]);

      if (
        isOperatorUnavailable(alloc.scheduledStart, alloc.scheduledEnd, blocks)
      ) {
        throw new HttpError(
          409,
          "OPERATOR_UNAVAILABLE",
          `${nextOp.user.name} is unavailable for this interval.`,
        );
      }
      const conflicts = checkAllocationConflicts({
        start: alloc.scheduledStart,
        end: alloc.scheduledEnd,
        machineId: alloc.equipmentId,
        attachmentId: alloc.attachmentId,
        operatorId: nextOp.id,
        targetVillageId: alloc.booking.field.villageId,
        activeAllocations: activeAllocs.map((a) => ({
          id: a.id,
          equipmentId: a.equipmentId,
          attachmentId: a.attachmentId,
          operatorId: a.operatorId,
          scheduledStart: a.scheduledStart,
          scheduledEnd: a.scheduledEnd,
          villageId: a.booking.field.villageId,
        })),
        travelLookup: buildTravelLookup(travelRows),
        defaultTravelMinutes,
        ignoreAllocationId: alloc.id,
      });
      if (conflicts.length > 0) {
        throw new HttpError(
          409,
          "SCHEDULING_CONFLICT",
          conflicts.map((c) => c.message).join(" "),
        );
      }

      await tx.resourceAllocation.update({
        where: { id: alloc.id },
        data: { operatorId: nextOp.id },
      });

      await tx.rescheduleEvent.create({
        data: {
          bookingId: alloc.bookingId,
          previousStart: alloc.scheduledStart,
          newStart: alloc.scheduledStart,
          reason: `Operator reassigned from ${alloc.operator.user.name} to ${nextOp.user.name}: ${reason}`,
          actorId: actor.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "OPERATOR_REASSIGNED",
          entity: "ResourceAllocation",
          entityId: alloc.id,
          reason,
          payload: {
            previousOperatorId: alloc.operatorId,
            newOperatorId: nextOp.id,
          },
        },
      });

      await notifyRoles(
        tx,
        ["OWNER", "DISPATCHER"],
        "Operator reassigned",
        `${alloc.booking.field.farmer.name}'s booking reassigned from ${alloc.operator.user.name} to ${nextOp.user.name}.`,
        [alloc.operator.userId, nextOp.userId],
      );

      return { allocationId: alloc.id, operatorId: nextOp.id };
    },
    { isolationLevel: "Serializable" },
  );
}

/**
 * Shared AllocationDisruption port implementation (Member 3 → Member 1 boundary).
 * Releases active allocations for an unavailable machine/attachment, preserves queue
 * timestamps, logs audit & reschedule events, and is idempotent on duplicate delivery.
 */
export function createAllocationDisruptionAdapter(
  actor: Account,
): AllocationDisruption {
  return {
    async invalidate(input: Unavailable, tx: Prisma.TransactionClient) {
      const eventKey = input.breakdownId
        ? `BREAKDOWN_INVALIDATED:${input.breakdownId}`
        : `MAINTENANCE_INVALIDATED:${input.maintenanceId}`;
      const alreadyHandled = await tx.auditLog.findFirst({
        where: { action: eventKey, entity: "Equipment", entityId: input.equipmentId },
      });
      if (alreadyHandled) {
        const ids =
          ((alreadyHandled.payload as { bookingIds?: string[] } | null)
            ?.bookingIds) ?? [];
        return { bookingIds: ids };
      }

      const equipment = await tx.equipment.findUnique({
        where: { id: input.equipmentId },
      });
      if (!equipment) {
        throw new HttpError(404, "NOT_FOUND", "Equipment not found.");
      }

      const from = new Date(input.unavailableFrom);
      const until = input.expectedAvailableAt
        ? new Date(input.expectedAvailableAt)
        : null;

      await tx.equipment.update({
        where: { id: equipment.id },
        data: { status: input.breakdownId ? "BREAKDOWN" : "MAINTENANCE" },
      });

      const active = await tx.resourceAllocation.findMany({
        where: {
          status: "ACTIVE",
          OR: [
            { equipmentId: equipment.id },
            { attachmentId: equipment.id },
          ],
        },
        include: {
          operator: true,
          booking: {
            include: {
              queueEntry_booking: true,
              field: { include: { farmer: true } },
            },
          },
        },
      });

      const impacted = active.filter((a) =>
        until
          ? intervalsOverlap(from, until, a.scheduledStart, a.scheduledEnd)
          : a.scheduledEnd.getTime() > from.getTime(),
      );

      const bookingIds: string[] = [];
      const extraUserIds: string[] = [];

      for (const alloc of impacted) {
        bookingIds.push(alloc.bookingId);
        extraUserIds.push(alloc.operator.userId);
        if (alloc.booking.field.farmer.userId) {
          extraUserIds.push(alloc.booking.field.farmer.userId);
        }

        await tx.resourceAllocation.update({
          where: { id: alloc.id },
          data: { status: "RELEASED" },
        });
        await tx.booking.update({
          where: { id: alloc.bookingId },
          data: {
            status: "RESCHEDULE_REQUIRED",
            reason: `${input.breakdownId ? "Machine breakdown" : "Maintenance"}: ${input.reason}`,
          },
        });
        await tx.bookingStatusHistory.create({
          data: {
            bookingId: alloc.bookingId,
            status: "RESCHEDULE_REQUIRED",
            actorId: actor.id,
            reason: `${equipment.name} unavailable: ${input.reason}`,
          },
        });
        await tx.rescheduleEvent.create({
          data: {
            bookingId: alloc.bookingId,
            previousStart: alloc.scheduledStart,
            newStart: null,
            reason: `${equipment.name} unavailable: ${input.reason}`,
            actorId: actor.id,
          },
        });
        if (!alloc.booking.queueEntry_booking) {
          await tx.queueEntry.create({
            data: {
              bookingId: alloc.bookingId,
              requestedAt: alloc.booking.createdAt,
              urgency: 4,
              weatherReady: true,
            },
          });
        }
      }

      if (bookingIds.length > 0) {
        await recalculateQueue(tx);
      }

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: eventKey,
          entity: "Equipment",
          entityId: equipment.id,
          reason: input.reason,
          payload: { bookingIds },
        },
      });

      await notifyRoles(
        tx,
        ["OWNER", "DISPATCHER"],
        input.breakdownId ? "Machine breakdown alert" : "Maintenance alert",
        `${equipment.name} marked unavailable (${input.reason}). ${bookingIds.length} booking(s) flagged for rescheduling.`,
        extraUserIds,
      );

      return { bookingIds };
    },
  };
}

export async function handleBreakdownDisruption(
  input: BreakdownDisruptionInput,
  actor: Account,
) {
  const result = await db.$transaction(async (tx) => {
    let breakdownId = input.breakdownId;
    if (!breakdownId) {
      const created = await tx.breakdown.create({
        data: {
          equipmentId: input.equipmentId,
          reportedById: actor.id,
          reason: input.reason,
          reportedAt: new Date(input.unavailableFrom),
          expectedAvailableAt: input.expectedAvailableAt
            ? new Date(input.expectedAvailableAt)
            : null,
          status: "REPORTED",
        },
      });
      breakdownId = created.id;
    }

    const adapter = createAllocationDisruptionAdapter(actor);
    const { bookingIds } = await adapter.invalidate(
      {
        equipmentId: input.equipmentId,
        unavailableFrom: input.unavailableFrom,
        expectedAvailableAt: input.expectedAvailableAt,
        reason: input.reason,
        breakdownId,
      },
      tx,
    );
    return { breakdownId, bookingIds };
  });

  const recommendations = result.bookingIds.length
    ? await recommendAllocations({ bookingIds: result.bookingIds })
    : { recommendations: [], skipped: [] };

  return {
    breakdownId: result.breakdownId,
    affectedBookingIds: result.bookingIds,
    recommendations: recommendations.recommendations,
    skipped: recommendations.skipped,
  };
}

/**
 * Idempotent JOB_COMPLETED resource release handler (Member 2 → Member 1).
 * Releases machine, attachment and operator ONLY on completion (not start/pause).
 */
export async function handleJobCompletedRelease(
  input: JobCompletedEventInput,
  actor: Account,
) {
  return db.$transaction(
    async (tx) => {
      const allocation = await tx.resourceAllocation.findUnique({
        where: { id: input.allocationId },
        include: {
          booking: {
            include: { field: { include: { farmer: true } }, service: true },
          },
          equipment: true,
          attachment: true,
          operator: { include: { user: true } },
        },
      });
      if (!allocation || allocation.bookingId !== input.bookingId) {
        throw new HttpError(
          404,
          "NOT_FOUND",
          "Matching allocation not found for booking.",
        );
      }

      if (allocation.status === "RELEASED" && allocation.booking.status === "COMPLETED") {
        return {
          bookingId: allocation.bookingId,
          allocationId: allocation.id,
          released: false,
          duplicate: true,
        };
      }

      await tx.resourceAllocation.update({
        where: { id: allocation.id },
        data: { status: "RELEASED" },
      });

      // Only flip back to AVAILABLE if not in BREAKDOWN / MAINTENANCE / RETIRED
      await tx.equipment.updateMany({
        where: {
          id: allocation.equipmentId,
          status: { in: ["RESERVED", "IN_USE"] },
        },
        data: { status: "AVAILABLE" },
      });
      if (allocation.attachmentId) {
        await tx.equipment.updateMany({
          where: {
            id: allocation.attachmentId,
            status: { in: ["RESERVED", "IN_USE"] },
          },
          data: { status: "AVAILABLE" },
        });
      }

      await tx.booking.update({
        where: { id: allocation.bookingId },
        data: { status: "COMPLETED" },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: allocation.bookingId,
          status: "COMPLETED",
          actorId: actor.id,
          reason: `Job completed at ${input.completedAt}. Resources released.`,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "JOB_COMPLETED_RELEASE",
          entity: "ResourceAllocation",
          entityId: allocation.id,
          reason: "Released machine, attachment and operator after completion",
          payload: {
            bookingId: allocation.bookingId,
            completedAt: input.completedAt,
            equipmentId: allocation.equipmentId,
            attachmentId: allocation.attachmentId,
            operatorId: allocation.operatorId,
          },
        },
      });

      await notifyRoles(
        tx,
        ["OWNER", "DISPATCHER"],
        "Resources released",
        `${allocation.equipment.name} & ${allocation.operator.user.name} released after completing ${allocation.booking.field.farmer.name}'s ${allocation.booking.service.name}.`,
      );

      return {
        bookingId: allocation.bookingId,
        allocationId: allocation.id,
        released: true,
        duplicate: false,
      };
    },
    { isolationLevel: "Serializable" },
  );
}

export async function getDisruptionsOverview() {
  const [breakdowns, operatorBlocks, affectedBookings, reschedules, equipment] =
    await Promise.all([
      db.breakdown.findMany({
        include: {
          equipment: true,
          reportedBy: { select: { name: true } },
          repairTask_breakdown: {
            include: { mechanic: { select: { name: true } } },
          },
        },
        orderBy: { reportedAt: "desc" },
        take: 30,
      }),
      db.operatorAvailability.findMany({
        where: { available: false },
        include: { operator: { include: { user: { select: { name: true } } } } },
        orderBy: { startsAt: "desc" },
        take: 30,
      }),
      db.booking.findMany({
        where: { status: "RESCHEDULE_REQUIRED" },
        include: {
          service: true,
          field: { include: { farmer: true, village: true, crop: true } },
          queueEntry_booking: true,
        },
        orderBy: { requestedDate: "asc" },
      }),
      db.rescheduleEvent.findMany({
        include: {
          booking: { include: { field: { include: { farmer: true } } } },
          actor: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.equipment.findMany({
        where: { isAttachment: false },
        select: { id: true, name: true, status: true },
        orderBy: { name: "asc" },
      }),
    ]);

  return {
    breakdowns: breakdowns.map((b) => ({
      id: b.id,
      equipmentId: b.equipmentId,
      equipmentName: b.equipment.name,
      equipmentStatus: b.equipment.status,
      reason: b.reason,
      status: b.status,
      reportedBy: b.reportedBy.name,
      reportedAt: b.reportedAt.toISOString(),
      expectedAvailableAt: b.expectedAvailableAt?.toISOString() ?? null,
      mechanic:
        b.repairTask_breakdown.map((t) => t.mechanic?.name).filter(Boolean).join(", ") ||
        null,
    })),
    operatorBlocks: operatorBlocks.map((o) => ({
      id: o.id,
      operatorId: o.operatorId,
      operatorName: o.operator.user.name,
      startsAt: o.startsAt.toISOString(),
      endsAt: o.endsAt.toISOString(),
    })),
    affectedBookings: affectedBookings.map((b) => ({
      id: b.id,
      farmerName: b.field.farmer.name,
      village: b.field.village.name,
      service: b.service.name,
      crop: b.field.crop.name,
      requestedDate: b.requestedDate.toISOString(),
      reason: b.reason,
      preservedRequestedAt:
        b.queueEntry_booking?.requestedAt.toISOString() ??
        b.createdAt.toISOString(),
      priority: b.queueEntry_booking?.priority ?? 0,
    })),
    reschedules: reschedules.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      farmerName: r.booking.field.farmer.name,
      previousStart: r.previousStart.toISOString(),
      newStart: r.newStart?.toISOString() ?? null,
      reason: r.reason,
      actor: r.actor.name,
      createdAt: r.createdAt.toISOString(),
    })),
    equipment,
  };
}

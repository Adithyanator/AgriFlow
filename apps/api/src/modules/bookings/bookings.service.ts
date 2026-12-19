import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type {
  Account,
  BookingInput,
  CreateBookingInput,
  CreateGroupBookingInput,
  QueueOverrideInput,
  UpdateBookingInput,
} from "@agriflow/shared";
import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
import type { BookingIntake } from "../../lib/contracts.js";
import { notifyRoles } from "../notifications/notifications.service.js";
import {
  calculateQueueScore,
  loadQueueWeights,
  recalculateQueue,
} from "./queue-engine.js";

const VALID_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ["QUEUED", "CANCELLED"],
  QUEUED: ["SCHEDULED", "RESCHEDULE_REQUIRED", "CANCELLED"],
  RESCHEDULE_REQUIRED: ["QUEUED", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "RESCHEDULE_REQUIRED", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function assertBookingTransition(from: string, to: string) {
  if (!VALID_TRANSITIONS[from]?.includes(to)) {
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      `Cannot move booking from ${from} to ${to}.`,
    );
  }
}

async function resolveRate(
  tx: Prisma.TransactionClient,
  serviceId: string,
  groupId: string | undefined,
  at: Date,
) {
  if (groupId) {
    const groupRate = await tx.groupRate.findFirst({
      where: { groupId, serviceId, validFrom: { lte: at } },
      orderBy: { validFrom: "desc" },
    });
    if (groupRate) return groupRate.rate;
  }
  const rate = await tx.rentalRate.findFirst({
    where: { serviceId, validFrom: { lte: at } },
    orderBy: { validFrom: "desc" },
  });
  return rate?.amount ?? null;
}

async function createBookingInTx(
  input: CreateBookingInput,
  actor: Account,
  tx: Prisma.TransactionClient,
) {
  const field = await tx.field.findUnique({
    where: { id: input.fieldId },
    include: { farmer: true, village: true, crop: true },
  });
  if (!field) throw new HttpError(404, "NOT_FOUND", "Field not found.");
  if (field.farmerId !== input.farmerId) {
    throw new HttpError(
      400,
      "FIELD_FARMER_MISMATCH",
      "Selected field does not belong to the specified farmer.",
    );
  }

  const service = await tx.rentalService.findUnique({
    where: { id: input.serviceId },
  });
  if (!service) throw new HttpError(404, "NOT_FOUND", "Service not found.");

  if (input.groupId) {
    const member = await tx.farmerGroupMember.findUnique({
      where: {
        groupId_farmerId: {
          groupId: input.groupId,
          farmerId: field.farmerId,
        },
      },
    });
    if (!member) {
      throw new HttpError(
        400,
        "GROUP_MEMBERSHIP_REQUIRED",
        "Farmer is not a member of the selected group.",
      );
    }
  }

  let requestedAt = new Date();
  if (input.enquiryId) {
    const enquiry = await tx.enquiry.findUnique({
      where: { id: input.enquiryId },
      include: { booking_enquiry: { select: { id: true } } },
    });
    if (!enquiry) throw new HttpError(404, "NOT_FOUND", "Enquiry not found.");
    if (enquiry.booking_enquiry) {
      throw new HttpError(
        409,
        "ENQUIRY_ALREADY_CONVERTED",
        "This enquiry has already been converted into a booking.",
      );
    }
    requestedAt = enquiry.receivedAt;
    await tx.enquiry.update({
      where: { id: enquiry.id },
      data: { status: "PROCESSED", farmerId: field.farmerId },
    });
  }

  const requestedDate = new Date(input.requestedDate);
  const appliedRentalRate = await resolveRate(
    tx,
    service.id,
    input.groupId,
    requestedDate,
  );
  const initialStatus = input.autoQueue ? "QUEUED" : "REQUESTED";
  const reasonParts = [
    input.preferredWindow !== "ANY"
      ? `Window: ${input.preferredWindow}`
      : undefined,
    input.attachmentRequired ? "Attachment required" : undefined,
    input.reason,
  ].filter(Boolean);
  const reasonText = reasonParts.length ? reasonParts.join(" · ") : null;

  const booking = await tx.booking.create({
    data: {
      fieldId: field.id,
      enquiryId: input.enquiryId,
      serviceId: service.id,
      groupId: input.groupId,
      requestedDate,
      estimatedArea: input.estimatedArea,
      estimatedDuration: input.estimatedDuration,
      status: initialStatus,
      appliedRentalRate,
      reason: reasonText,
    },
  });

  if (input.groupId) {
    await tx.bookingGroup.create({
      data: {
        groupId: input.groupId,
        bookingId: booking.id,
        batchId: input.batchId ?? randomUUID(),
      },
    });
  }

  await tx.bookingStatusHistory.create({
    data: {
      bookingId: booking.id,
      status: initialStatus,
      actorId: actor.id,
      reason: input.enquiryId
        ? "Created from phone/voice enquiry"
        : "Booking created",
    },
  });

  const weights = await loadQueueWeights(tx);
  const score = calculateQueueScore({
    requestedAt,
    requestedDate,
    urgency: input.urgency,
    weatherReady: true,
    weights,
  });

  await tx.queueEntry.create({
    data: {
      bookingId: booking.id,
      requestedAt,
      urgency: input.urgency,
      weatherReady: true,
      priority: score.finalPriority,
    },
  });

  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      action: "BOOKING_CREATED",
      entity: "Booking",
      entityId: booking.id,
      reason: reasonText ?? "Assisted booking created",
      payload: {
        farmerId: field.farmerId,
        fieldId: field.id,
        village: field.village.name,
        service: service.name,
        urgency: input.urgency,
        preferredWindow: input.preferredWindow,
        appliedRentalRate: appliedRentalRate?.toString() ?? null,
      },
    },
  });

  const extraRecipients = field.farmer.userId ? [field.farmer.userId] : [];
  await notifyRoles(
    tx,
    ["OWNER", "DISPATCHER"],
    "Booking created",
    `${field.farmer.name} · ${service.name} in ${field.village.name} (${initialStatus}).`,
    extraRecipients,
  );

  return { bookingId: booking.id, status: initialStatus, appliedRentalRate };
}

export function createBookingIntakeAdapter(actor: Account): BookingIntake {
  return {
    async create(input: BookingInput, tx: Prisma.TransactionClient) {
      const created = await createBookingInTx(
        {
          ...input,
          urgency: 3,
          preferredWindow: "ANY",
          attachmentRequired: false,
          autoQueue: true,
        },
        actor,
        tx,
      );
      return { bookingId: created.bookingId };
    },
  };
}

export async function createBooking(input: CreateBookingInput, actor: Account) {
  return db.$transaction((tx) => createBookingInTx(input, actor, tx), {
    isolationLevel: "Serializable",
  });
}

export async function createGroupBooking(
  input: CreateGroupBookingInput,
  actor: Account,
) {
  const batchId = randomUUID();
  return db.$transaction(
    async (tx) => {
      const createdIds: string[] = [];
      for (const item of input.items) {
        const result = await createBookingInTx(
          {
            farmerId: item.farmerId,
            fieldId: item.fieldId,
            groupId: input.groupId,
            serviceId: input.serviceId,
            requestedDate: input.requestedDate,
            estimatedArea: item.estimatedArea,
            estimatedDuration: item.estimatedDuration,
            urgency: input.urgency,
            preferredWindow: input.preferredWindow,
            attachmentRequired: false,
            reason: input.reason,
            autoQueue: true,
            batchId,
          },
          actor,
          tx,
        );
        createdIds.push(result.bookingId);
      }
      return { batchId, bookingIds: createdIds };
    },
    { isolationLevel: "Serializable" },
  );
}

export const listbookings: Read = async (actor) =>
  (
    await db.booking.findMany({
      where:
        actor.role === "FARMER"
          ? { field: { farmer: { userId: actor.id } } }
          : {},
      include: {
        service: true,
        field: { include: { farmer: true, village: true, crop: true } },
        group: true,
        queueEntry_booking: true,
      },
      orderBy: { createdAt: "desc" },
    })
  ).map((b) =>
    row(b, b.field.farmer.name, b.status, {
      Farmer: b.field.farmer.name,
      Field: b.field.name,
      Village: b.field.village.name,
      Crop: b.field.crop.name,
      Service: b.service.name,
      Group: b.group?.name,
      Rate: b.appliedRentalRate
        ? "₹" + b.appliedRentalRate + "/" + b.service.unit
        : undefined,
      "Requested date": b.requestedDate.toISOString(),
      Area: b.estimatedArea + " ac",
      Duration: b.estimatedDuration + " h",
      Priority: b.queueEntry_booking?.priority,
      Urgency: b.queueEntry_booking?.urgency,
    }),
  );

export async function getBookingDetails(bookingId: string, actor: Account) {
  const booking = await db.booking.findFirst({
    where: {
      id: bookingId,
      ...(actor.role === "FARMER"
        ? { field: { farmer: { userId: actor.id } } }
        : {}),
    },
    include: {
      service: true,
      group: true,
      enquiry: { select: { id: true, source: true, notes: true, receivedAt: true } },
      field: {
        include: {
          farmer: true,
          village: { include: { district: true } },
          crop: { include: { weatherRule_crop: true } },
          season: true,
        },
      },
      bookingGroup_booking: true,
      queueEntry_booking: true,
      bookingStatusHistory_booking: {
        include: { actor: { select: { name: true, role: true } } },
        orderBy: { createdAt: "desc" },
      },
      rescheduleEvent_booking: {
        include: { actor: { select: { name: true, role: true } } },
        orderBy: { createdAt: "desc" },
      },
      resourceAllocation_booking: {
        include: {
          equipment: true,
          attachment: true,
          operator: { include: { user: { select: { name: true } } } },
          job_allocation: { select: { id: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");

  const auditLogs = await db.auditLog.findMany({
    where: {
      entity: { in: ["Booking", "QueueEntry"] },
      entityId: {
        in: [
          booking.id,
          ...(booking.queueEntry_booking ? [booking.queueEntry_booking.id] : []),
        ],
      },
    },
    include: { actor: { select: { name: true, role: true } } },
    orderBy: { createdAt: "desc" },
  });

  const weights = await db.$transaction((tx) => loadQueueWeights(tx));
  const queueBreakdown = booking.queueEntry_booking
    ? calculateQueueScore({
        requestedAt: booking.queueEntry_booking.requestedAt,
        requestedDate: booking.requestedDate,
        urgency: booking.queueEntry_booking.urgency || 3,
        weatherReady: booking.queueEntry_booking.weatherReady,
        overridePriority: booking.queueEntry_booking.overrideReason
          ? booking.queueEntry_booking.priority
          : null,
        overrideReason: booking.queueEntry_booking.overrideReason,
        weights,
        isRescheduled: booking.rescheduleEvent_booking.length > 0,
      })
    : null;

  return {
    id: booking.id,
    status: booking.status,
    requestedDate: booking.requestedDate.toISOString(),
    estimatedArea: booking.estimatedArea.toString(),
    estimatedDuration: booking.estimatedDuration.toString(),
    appliedRentalRate: booking.appliedRentalRate?.toString() ?? null,
    reason: booking.reason,
    createdAt: booking.createdAt.toISOString(),
    farmer: {
      id: booking.field.farmer.id,
      name: booking.field.farmer.name,
      phone: booking.field.farmer.phone,
    },
    field: {
      id: booking.field.id,
      name: booking.field.name,
      area: booking.field.area.toString(),
      unit: booking.field.unit,
      village: booking.field.village.name,
      district: booking.field.village.district.name,
      crop: booking.field.crop.name,
      season: booking.field.season.name,
      rainThresholdMm:
        booking.field.crop.weatherRule_crop?.thresholdMm.toString() ?? null,
    },
    service: {
      id: booking.service.id,
      name: booking.service.name,
      unit: booking.service.unit,
    },
    group: booking.group
      ? {
          id: booking.group.id,
          name: booking.group.name,
          batchId: booking.bookingGroup_booking?.batchId ?? null,
        }
      : null,
    enquiry: booking.enquiry
      ? {
          id: booking.enquiry.id,
          source: booking.enquiry.source,
          notes: booking.enquiry.notes,
          receivedAt: booking.enquiry.receivedAt.toISOString(),
        }
      : null,
    queue: booking.queueEntry_booking
      ? {
          id: booking.queueEntry_booking.id,
          requestedAt: booking.queueEntry_booking.requestedAt.toISOString(),
          urgency: booking.queueEntry_booking.urgency,
          weatherReady: booking.queueEntry_booking.weatherReady,
          priority: booking.queueEntry_booking.priority,
          overrideReason: booking.queueEntry_booking.overrideReason,
          breakdown: queueBreakdown,
        }
      : null,
    allocations: booking.resourceAllocation_booking.map((a) => ({
      id: a.id,
      status: a.status,
      machineName: a.equipment.name,
      machineId: a.equipmentId,
      attachmentName: a.attachment?.name ?? null,
      attachmentId: a.attachmentId,
      operatorName: a.operator.user.name,
      operatorId: a.operatorId,
      scheduledStart: a.scheduledStart.toISOString(),
      scheduledEnd: a.scheduledEnd.toISOString(),
      jobId: a.job_allocation?.id ?? null,
      jobStatus: a.job_allocation?.status ?? null,
    })),
    statusHistory: booking.bookingStatusHistory_booking.map((h) => ({
      id: h.id,
      status: h.status,
      reason: h.reason,
      actor: h.actor.name,
      role: h.actor.role,
      createdAt: h.createdAt.toISOString(),
    })),
    rescheduleHistory: booking.rescheduleEvent_booking.map((r) => ({
      id: r.id,
      previousStart: r.previousStart.toISOString(),
      newStart: r.newStart?.toISOString() ?? null,
      reason: r.reason,
      actor: r.actor.name,
      createdAt: r.createdAt.toISOString(),
    })),
    notes: auditLogs
      .filter((l) => l.action === "BOOKING_NOTE")
      .map((l) => ({
        id: l.id,
        note: l.reason ?? "",
        actor: l.actor.name,
        createdAt: l.createdAt.toISOString(),
      })),
    auditTrail: auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      reason: l.reason,
      actor: l.actor.name,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export async function getBookingOptions() {
  const [farmers, services, groups, enquiries] = await Promise.all([
    db.farmer.findMany({
      include: {
        village: true,
        field_farmer: { include: { crop: true, village: true } },
        farmerGroupMember_farmer: { select: { groupId: true } },
      },
      orderBy: { name: "asc" },
    }),
    db.rentalService.findMany({
      include: { rentalRate_service: { orderBy: { validFrom: "desc" }, take: 1 } },
      orderBy: { name: "asc" },
    }),
    db.farmerGroup.findMany({
      include: {
        groupRate_group: { orderBy: { validFrom: "desc" } },
        farmerGroupMember_group: { select: { farmerId: true } },
      },
      orderBy: { name: "asc" },
    }),
    db.enquiry.findMany({
      where: { status: "PENDING" },
      orderBy: { receivedAt: "desc" },
    }),
  ]);

  return {
    farmers: farmers.map((f) => ({
      id: f.id,
      name: f.name,
      phone: f.phone,
      village: f.village.name,
      groupIds: f.farmerGroupMember_farmer.map((m) => m.groupId),
      fields: f.field_farmer.map((fld) => ({
        id: fld.id,
        name: fld.name,
        crop: fld.crop.name,
        village: fld.village.name,
        area: fld.area.toString(),
        unit: fld.unit,
      })),
    })),
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      unit: s.unit,
      rate: s.rentalRate_service[0]?.amount.toString() ?? null,
    })),
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      memberIds: g.farmerGroupMember_group.map((m) => m.farmerId),
      rates: g.groupRate_group.map((r) => ({
        serviceId: r.serviceId,
        rate: r.rate.toString(),
        unit: r.unit,
      })),
    })),
    enquiries: enquiries.map((e) => ({
      id: e.id,
      contactName: e.contactName,
      phone: e.phone,
      farmerId: e.farmerId,
      source: e.source,
      notes: e.notes,
    })),
  };
}

export async function updateBooking(
  bookingId: string,
  input: UpdateBookingInput,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { queueEntry_booking: true },
    });
    if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    if (!["REQUESTED", "QUEUED", "RESCHEDULE_REQUIRED"].includes(booking.status)) {
      throw new HttpError(
        409,
        "LOCKED",
        "Only pending, queued or rescheduled bookings can be edited.",
      );
    }

    const serviceId = input.serviceId ?? booking.serviceId;
    const requestedDate = input.requestedDate
      ? new Date(input.requestedDate)
      : booking.requestedDate;
    const appliedRentalRate =
      input.serviceId || input.requestedDate
        ? await resolveRate(
            tx,
            serviceId,
            booking.groupId ?? undefined,
            requestedDate,
          )
        : booking.appliedRentalRate;

    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: {
        serviceId,
        requestedDate,
        estimatedArea: input.estimatedArea ?? booking.estimatedArea,
        estimatedDuration: input.estimatedDuration ?? booking.estimatedDuration,
        appliedRentalRate,
        reason: input.reason ?? booking.reason,
      },
    });

    if (input.urgency !== undefined && booking.queueEntry_booking) {
      await tx.queueEntry.update({
        where: { id: booking.queueEntry_booking.id },
        data: { urgency: input.urgency },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "BOOKING_UPDATED",
        entity: "Booking",
        entityId: bookingId,
        reason: input.reason ?? "Booking details updated",
        payload: input,
      },
    });

    await recalculateQueue(tx);
    return { id: updated.id, status: updated.status };
  });
}

export async function approveBooking(bookingId: string, actor: Account) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        field: { include: { farmer: true, village: true } },
        service: true,
        queueEntry_booking: true,
      },
    });
    if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    assertBookingTransition(booking.status, "QUEUED");

    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "QUEUED" },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        status: "QUEUED",
        actorId: actor.id,
        reason:
          booking.status === "RESCHEDULE_REQUIRED"
            ? "Re-queued with original request timestamp preserved"
            : "Approved and queued for scheduling",
      },
    });

    if (!booking.queueEntry_booking) {
      await tx.queueEntry.create({
        data: {
          bookingId,
          requestedAt: booking.createdAt,
          urgency: 3,
          weatherReady: true,
        },
      });
    }

    await recalculateQueue(tx);

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "BOOKING_APPROVED",
        entity: "Booking",
        entityId: bookingId,
        reason: "Approved into AgriQueue",
      },
    });

    return { id: bookingId, status: "QUEUED" };
  });
}

export async function cancelBooking(
  bookingId: string,
  reason: string,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        field: { include: { farmer: true } },
        service: true,
        resourceAllocation_booking: { where: { status: "ACTIVE" } },
      },
    });
    if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    assertBookingTransition(booking.status, "CANCELLED");

    for (const allocation of booking.resourceAllocation_booking) {
      await tx.resourceAllocation.update({
        where: { id: allocation.id },
        data: { status: "RELEASED" },
      });
      await tx.equipment.update({
        where: { id: allocation.equipmentId },
        data: { status: "AVAILABLE" },
      });
      if (allocation.attachmentId) {
        await tx.equipment.update({
          where: { id: allocation.attachmentId },
          data: { status: "AVAILABLE" },
        });
      }
    }

    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "CANCELLED", reason },
    });

    await tx.bookingStatusHistory.create({
      data: { bookingId, status: "CANCELLED", actorId: actor.id, reason },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "BOOKING_CANCELLED",
        entity: "Booking",
        entityId: bookingId,
        reason,
      },
    });

    await notifyRoles(
      tx,
      ["OWNER", "DISPATCHER"],
      "Booking cancelled",
      `${booking.field.farmer.name} · ${booking.service.name} cancelled. Reason: ${reason}`,
      booking.field.farmer.userId ? [booking.field.farmer.userId] : [],
    );

    return { id: bookingId, status: "CANCELLED" };
  });
}

export async function rescheduleBooking(
  bookingId: string,
  reason: string,
  actor: Account,
  newDate?: string,
) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        field: { include: { farmer: true } },
        service: true,
        queueEntry_booking: true,
        resourceAllocation_booking: {
          where: { status: "ACTIVE" },
          include: { operator: true },
        },
      },
    });
    if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    assertBookingTransition(booking.status, "RESCHEDULE_REQUIRED");

    const previousStart =
      booking.resourceAllocation_booking[0]?.scheduledStart ??
      booking.requestedDate;
    const targetDate = newDate ? new Date(newDate) : booking.requestedDate;

    const affectedOperators: string[] = [];
    for (const allocation of booking.resourceAllocation_booking) {
      affectedOperators.push(allocation.operator.userId);
      await tx.resourceAllocation.update({
        where: { id: allocation.id },
        data: { status: "RELEASED" },
      });
      await tx.equipment.updateMany({
        where: { id: allocation.equipmentId, status: "RESERVED" },
        data: { status: "AVAILABLE" },
      });
      if (allocation.attachmentId) {
        await tx.equipment.updateMany({
          where: { id: allocation.attachmentId, status: "RESERVED" },
          data: { status: "AVAILABLE" },
        });
      }
    }

    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: "RESCHEDULE_REQUIRED",
        requestedDate: targetDate,
        reason,
      },
    });

    await tx.rescheduleEvent.create({
      data: {
        bookingId,
        previousStart,
        newStart: newDate ? targetDate : null,
        reason,
        actorId: actor.id,
      },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        status: "RESCHEDULE_REQUIRED",
        actorId: actor.id,
        reason,
      },
    });

    // Ensure QueueEntry exists and ALWAYS preserves original requestedAt
    if (!booking.queueEntry_booking) {
      await tx.queueEntry.create({
        data: {
          bookingId,
          requestedAt: booking.createdAt,
          urgency: 3,
          weatherReady: true,
        },
      });
    }

    await recalculateQueue(tx);

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "BOOKING_RESCHEDULED",
        entity: "Booking",
        entityId: bookingId,
        reason,
        payload: {
          previousStart: previousStart.toISOString(),
          newStart: newDate ?? null,
          preservedRequestedAt:
            booking.queueEntry_booking?.requestedAt.toISOString() ??
            booking.createdAt.toISOString(),
        },
      },
    });

    await notifyRoles(
      tx,
      ["OWNER", "DISPATCHER"],
      "Booking rescheduled",
      `${booking.field.farmer.name} · ${booking.service.name} marked for rescheduling. Reason: ${reason}`,
      [
        ...affectedOperators,
        ...(booking.field.farmer.userId ? [booking.field.farmer.userId] : []),
      ],
    );

    return { id: bookingId, status: "RESCHEDULE_REQUIRED" };
  });
}

export async function addBookingNote(
  bookingId: string,
  note: string,
  actor: Account,
) {
  const booking = await db.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const entry = await db.auditLog.create({
    data: {
      actorId: actor.id,
      action: "BOOKING_NOTE",
      entity: "Booking",
      entityId: bookingId,
      reason: note,
    },
    include: { actor: { select: { name: true } } },
  });
  return {
    id: entry.id,
    note: entry.reason ?? "",
    actor: entry.actor.name,
    createdAt: entry.createdAt.toISOString(),
  };
}

export async function getQueueDashboard() {
  const weights = await db.$transaction((tx) => loadQueueWeights(tx));
  const entries = await db.queueEntry.findMany({
    where: {
      booking: {
        status: { in: ["QUEUED", "RESCHEDULE_REQUIRED", "REQUESTED"] },
      },
    },
    include: {
      booking: {
        include: {
          service: true,
          field: {
            include: {
              farmer: true,
              village: true,
              crop: true,
            },
          },
          rescheduleEvent_booking: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
    },
  });

  const overrideLogs = entries.length
    ? await db.auditLog.findMany({
        where: {
          entity: "QueueEntry",
          action: "QUEUE_OVERRIDE",
          entityId: { in: entries.map((e) => e.id) },
        },
        include: { actor: { select: { name: true, role: true } } },
        orderBy: { createdAt: "desc" },
      })
    : [];

  const availableMachinesCount = await db.equipment.count({
    where: { isAttachment: false, status: { in: ["AVAILABLE", "RESERVED"] } },
  });
  const availableOperatorsCount = await db.operator.count();

  const items = entries
    .map((q) => {
      const breakdown = calculateQueueScore({
        requestedAt: q.requestedAt,
        requestedDate: q.booking.requestedDate,
        urgency: q.urgency || 3,
        weatherReady: q.weatherReady,
        overridePriority: q.overrideReason ? q.priority : null,
        overrideReason: q.overrideReason,
        weights,
        isRescheduled: q.booking.rescheduleEvent_booking.length > 0,
      });
      const eligible =
        q.booking.status === "QUEUED" &&
        q.weatherReady &&
        availableMachinesCount > 0 &&
        availableOperatorsCount > 0;
      const eligibilityReason = !q.weatherReady
        ? "Weather hold"
        : q.booking.status !== "QUEUED"
          ? `Status: ${q.booking.status}`
          : availableMachinesCount === 0
            ? "No machines available"
            : "Eligible for scheduling";
      return {
        id: q.id,
        bookingId: q.bookingId,
        farmerName: q.booking.field.farmer.name,
        village: q.booking.field.village.name,
        field: q.booking.field.name,
        crop: q.booking.field.crop.name,
        service: q.booking.service.name,
        status: q.booking.status,
        requestedAt: q.requestedAt.toISOString(),
        requestedDate: q.booking.requestedDate.toISOString(),
        urgency: q.urgency || 3,
        weatherReady: q.weatherReady,
        priority: breakdown.finalPriority,
        overrideReason: q.overrideReason,
        eligible,
        eligibilityReason,
        rescheduled: q.booking.rescheduleEvent_booking.length > 0,
        breakdown,
      };
    })
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Date.parse(a.requestedAt) - Date.parse(b.requestedAt),
    )
    .map((item, idx) => ({ ...item, position: idx + 1 }));

  return {
    weights: {
      waiting: weights.waiting,
      urgency: weights.urgency,
      timeWindow: weights.timeWindow,
      waitCapDays: weights.waitCapDays,
      starvationBoostDays: weights.starvationBoostDays,
    },
    items,
    overrideHistory: overrideLogs.map((l) => ({
      id: l.id,
      queueEntryId: l.entityId,
      actor: l.actor.name,
      reason: l.reason,
      payload: l.payload,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export const listqueue: Read = async () => {
  const { items } = await getQueueDashboard();
  return items.map((q) =>
    row({ id: q.id, createdAt: new Date(q.requestedAt) }, q.farmerName, q.status, {
      Farmer: q.farmerName,
      Village: q.village,
      Service: q.service,
      Crop: q.crop,
      "Requested at": q.requestedAt,
      Urgency: q.urgency,
      Weather: q.weatherReady ? "Ready" : "Waiting",
      Wait: `${q.breakdown.waitingDays} d`,
      Priority: q.priority,
      Position: `#${q.position}`,
      "Override reason": q.overrideReason,
    }),
  );
};

export async function overrideQueuePriority(
  queueEntryId: string,
  input: QueueOverrideInput,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const entry = await tx.queueEntry.findUnique({
      where: { id: queueEntryId },
      include: { booking: { include: { field: { include: { farmer: true } } } } },
    });
    if (!entry) throw new HttpError(404, "NOT_FOUND", "Queue entry not found.");

    const previousPriority = entry.priority;
    const updated = await tx.queueEntry.update({
      where: { id: queueEntryId },
      data: {
        priority: input.priority,
        overrideReason: input.reason,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "QUEUE_OVERRIDE",
        entity: "QueueEntry",
        entityId: queueEntryId,
        reason: input.reason,
        payload: {
          bookingId: entry.bookingId,
          farmer: entry.booking.field.farmer.name,
          previousPriority,
          newPriority: input.priority,
        },
      },
    });

    await notifyRoles(
      tx,
      ["OWNER", "DISPATCHER"],
      "Queue priority overridden",
      `${entry.booking.field.farmer.name} moved from priority ${previousPriority} to ${input.priority}. Reason: ${input.reason}`,
    );

    return {
      id: updated.id,
      bookingId: updated.bookingId,
      previousPriority,
      priority: updated.priority,
      overrideReason: updated.overrideReason,
    };
  });
}

export async function triggerQueueRecalculation(actor: Account) {
  return db.$transaction(async (tx) => {
    const updatedCount = await recalculateQueue(tx);
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "QUEUE_RECALCULATED",
        entity: "QueueEntry",
        entityId: actor.id,
        reason: `Recalculated ${updatedCount} queue entries`,
      },
    });
    return { updatedCount };
  });
}

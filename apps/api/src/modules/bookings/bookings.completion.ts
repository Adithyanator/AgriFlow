import type { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
import { HttpError } from "../../utils/http.js";
import { notifyRoles } from "../notifications/notifications.service.js";

/**
 * Transaction-bound booking completion & resource release adapter (Member 2 → Member 1).
 * MUST execute entirely inside the caller's Prisma transaction (never starts its own).
 */
export async function completeBooking(
  bookingId: string,
  actor: Account,
  tx: Prisma.TransactionClient,
): Promise<void> {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: { select: { name: true } },
      field: { include: { farmer: { select: { name: true, userId: true } } } },
      resourceAllocation_booking: {
        where: { status: "ACTIVE" },
        include: {
          equipment: { select: { id: true, name: true } },
          operator: { select: { id: true, userId: true, user: { select: { name: true } } } },
        },
      },
    },
  });

  if (!booking) {
    throw new HttpError(404, "NOT_FOUND", "Booking not found for completion.");
  }

  // Idempotent guard: already completed with no remaining active allocations
  if (
    booking.status === "COMPLETED" &&
    booking.resourceAllocation_booking.length === 0
  ) {
    return;
  }

  if (
    !["SCHEDULED", "IN_PROGRESS", "COMPLETED"].includes(booking.status)
  ) {
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      `Cannot complete booking in status ${booking.status}.`,
    );
  }

  const releasedEquipmentNames: string[] = [];
  const notifyExtras: string[] = [];
  if (booking.field.farmer.userId) {
    notifyExtras.push(booking.field.farmer.userId);
  }

  for (const allocation of booking.resourceAllocation_booking) {
    // Updating status to RELEASED fires the DB sync_slots() trigger inside this same tx
    await tx.resourceAllocation.update({
      where: { id: allocation.id },
      data: { status: "RELEASED" },
    });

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

    releasedEquipmentNames.push(allocation.equipment.name);
    notifyExtras.push(allocation.operator.userId);
  }

  if (booking.status !== "COMPLETED") {
    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "COMPLETED" },
    });
    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        status: "COMPLETED",
        actorId: actor.id,
        reason:
          "Completed via verified field job. Active resources released in the same transaction.",
      },
    });
  }

  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      action: "BOOKING_COMPLETED_RELEASE",
      entity: "Booking",
      entityId: bookingId,
      reason: "Booking completed and resources released",
      payload: {
        releasedAllocationIds: booking.resourceAllocation_booking.map(
          (a) => a.id,
        ),
        releasedEquipment: releasedEquipmentNames,
      },
    },
  });

  await notifyRoles(
    tx,
    ["OWNER", "DISPATCHER"],
    "Booking completed",
    `${booking.field.farmer.name} · ${booking.service.name} completed.${releasedEquipmentNames.length ? ` Released: ${releasedEquipmentNames.join(", ")}.` : ""}`,
    notifyExtras,
  );
}

import type { Prisma } from "@prisma/client";
import type { Account, BookingInput } from "@agriflow/shared";
import type { BookingIntake, BreakdownReporting } from "./contracts.js";
import { HttpError } from "../utils/http.js";
import { createBookingIntakeAdapter } from "../modules/bookings/bookings.service.js";
import { createAllocationDisruptionAdapter } from "../modules/scheduling/scheduling.service.js";
import { notifyRoles } from "../modules/notifications/notifications.service.js";

/**
 * Transaction-bound BookingIntake adapter (Member 2 → Member 1).
 * Resolves the actor from the enquiry's capturedBy user (or fallback owner),
 * preserves enquiryId and originalRequestTimestamp, and stays inside caller's tx.
 */
export const bookingIntakeAdapter: BookingIntake = {
  async create(input: BookingInput, tx: Prisma.TransactionClient) {
    let actorUser: Account | null = null;

    if (input.enquiryId) {
      const enquiry = await tx.enquiry.findUnique({
        where: { id: input.enquiryId },
        include: {
          capturedBy: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
      });
      if (!enquiry) {
        throw new HttpError(404, "NOT_FOUND", "Enquiry not found.");
      }
      actorUser = enquiry.capturedBy;
    }

    if (!actorUser) {
      actorUser = await tx.user.findFirst({
        where: { role: "OWNER", active: true },
        select: { id: true, name: true, email: true, role: true },
      });
    }
    if (!actorUser) {
      throw new HttpError(
        409,
        "ACTOR_MISSING",
        "No active staff account available to record booking intake.",
      );
    }

    const adapter = createBookingIntakeAdapter(actorUser);
    const { bookingId } = await adapter.create(input, tx);

    if (input.enquiryId && input.originalRequestTimestamp) {
      const requestedAt = new Date(input.originalRequestTimestamp);
      await tx.booking.update({
        where: { id: bookingId },
        data: { enquiryId: input.enquiryId },
      });
      await tx.queueEntry.updateMany({
        where: { bookingId },
        data: { requestedAt },
      });
    }

    return { bookingId };
  },
};

/**
 * Safeguard linkSource hook ensuring enquiry link and original request timestamp
 * are preserved on both Booking and QueueEntry inside caller's tx.
 */
export async function linkBookingSource(
  bookingId: string,
  enquiryId: string,
  receivedAt: Date,
  tx: Prisma.TransactionClient,
): Promise<void> {
  await tx.booking.update({
    where: { id: bookingId },
    data: { enquiryId },
  });
  await tx.queueEntry.updateMany({
    where: { bookingId },
    data: { requestedAt: receivedAt },
  });
}

/**
 * Transaction-bound BreakdownReporting adapter (Member 2 → Member 3 / Member 1).
 * Creates the Breakdown record, marks equipment BREAKDOWN, invalidates affected
 * active allocations while preserving queue timestamps, and notifies staff — all in tx.
 */
export const breakdownReportingAdapter: BreakdownReporting = {
  async create(input, tx: Prisma.TransactionClient) {
    const reporter = await tx.user.findUnique({
      where: { id: input.reportedById },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!reporter) {
      throw new HttpError(404, "NOT_FOUND", "Reporting user not found.");
    }

    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
    });
    if (!equipment) {
      throw new HttpError(404, "NOT_FOUND", "Equipment not found.");
    }

    const details = `[${input.severity}] ${input.reason} (Location: ${input.location})`;
    const breakdown = await tx.breakdown.create({
      data: {
        equipmentId: input.equipmentId,
        jobId: input.jobId,
        reportedById: input.reportedById,
        reason: details,
        reportedAt: new Date(input.reportedAt),
        status: "REPORTED",
      },
      select: { id: true },
    });

    const disruption = createAllocationDisruptionAdapter(reporter);
    await disruption.invalidate(
      {
        equipmentId: input.equipmentId,
        unavailableFrom: input.reportedAt,
        reason: details,
        breakdownId: breakdown.id,
      },
      tx,
    );

    // Also ensure the active job's own allocation is released even if its scheduledEnd drifted before reportedAt
    const job = await tx.job.findUnique({
      where: { id: input.jobId },
      include: {
        allocation: {
          include: {
            booking: { include: { queueEntry_booking: true } },
          },
        },
      },
    });
    if (job && job.allocation.status === "ACTIVE") {
      await tx.resourceAllocation.update({
        where: { id: job.allocation.id },
        data: { status: "RELEASED" },
      });
      await tx.booking.update({
        where: { id: job.allocation.bookingId },
        data: {
          status: "RESCHEDULE_REQUIRED",
          reason: `Machine breakdown: ${details}`,
        },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: job.allocation.bookingId,
          status: "RESCHEDULE_REQUIRED",
          actorId: reporter.id,
          reason: `${equipment.name} unavailable: ${details}`,
        },
      });
      await tx.rescheduleEvent.create({
        data: {
          bookingId: job.allocation.bookingId,
          previousStart: job.allocation.scheduledStart,
          newStart: null,
          reason: `${equipment.name} unavailable: ${details}`,
          actorId: reporter.id,
        },
      });
    }

    await notifyRoles(
      tx,
      ["MECHANIC"],
      "Breakdown reported",
      `${equipment.name} reported (${input.severity}) at ${input.location}: ${input.reason}`,
    );

    return { breakdownId: breakdown.id };
  },
};

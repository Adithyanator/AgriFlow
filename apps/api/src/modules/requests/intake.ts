import { z } from "zod";
import { bookingInput, id, type Account } from "@agriflow/shared";
import type { Prisma } from "@prisma/client";
import type { BookingIntake } from "../../lib/contracts.js";
import { db } from "../../lib/db.js";
import {
  audit,
  conflict,
  missing,
  unavailable,
} from "../farmers/operations.js";
// Member 1 can bind its implementation here without altering the shared interface.
// Linking the source must be performed by the receiver before queue ordering.
export const intakePorts: {
  booking?: BookingIntake;
  linkSource?: (
    bookingId: string,
    enquiryId: string,
    receivedAt: Date,
    tx: Prisma.TransactionClient,
  ) => Promise<void>;
} = {};
export const updateRequest = z.strictObject({
  farmerId: id.optional(),
  notes: z.string().trim().max(1000),
  callbackRequired: z.boolean().default(false),
});
export async function requestDetail(requestId: string) {
  const request = await db.enquiry.findUnique({
    where: { id: requestId },
    include: {
      farmer: true,
      booking_enquiry: { select: { id: true, status: true } },
      enquiryAttachment_enquiry: { select: { id: true, mimeType: true } },
    },
  });
  if (!request) missing("Request not found.");
  const duplicates = await db.enquiry.findMany({
    where: { phone: request.phone, status: "PENDING", id: { not: request.id } },
    select: { id: true, contactName: true, receivedAt: true },
    take: 10,
  });
  return { ...request, duplicates };
}
export async function update(
  requestId: string,
  input: z.infer<typeof updateRequest>,
  actor: Account,
) {
  return db.$transaction(
    async (tx) => {
      const request = await tx.enquiry.findUnique({ where: { id: requestId } });
      if (!request) missing("Request not found.");
      if (request.status !== "PENDING")
        conflict("Converted requests cannot be edited.");
      if (
        input.farmerId &&
        !(await tx.farmer.findUnique({ where: { id: input.farmerId } }))
      )
        missing("Farmer not found.");
      const saved = await tx.enquiry.update({
        where: { id: requestId },
        data: input,
      });
      await audit(tx, actor.id, "Enquiry", requestId, "request.updated");
      return saved;
    },
    { isolationLevel: "Serializable" },
  );
}
export async function convert(requestId: string, raw: unknown, actor: Account) {
  const input = bookingInput.parse(raw);
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Enquiry" WHERE id = ${requestId}::uuid FOR UPDATE`;
      const request = await tx.enquiry.findUnique({
        where: { id: requestId },
        include: { booking_enquiry: true },
      });
      if (!request) missing("Request not found.");
      if (request.booking_enquiry) {
        const previous = request.booking_enquiry;
        if (
          previous.fieldId !== input.fieldId ||
          previous.serviceId !== input.serviceId ||
          previous.groupId !== (input.groupId ?? null) ||
          !previous.estimatedArea.eq(input.estimatedArea) ||
          !previous.estimatedDuration.eq(input.estimatedDuration) ||
          previous.requestedDate.toISOString() !==
            new Date(input.requestedDate).toISOString() ||
          request.farmerId !== input.farmerId
        )
          conflict("This enquiry already has a different booking.");
        return { bookingId: previous.id };
      }
      if (request.status !== "PENDING")
        conflict("This enquiry was already processed.");
      const field = await tx.field.findUnique({ where: { id: input.fieldId } });
      if (!field || field.farmerId !== input.farmerId)
        conflict("Choose a field belonging to this farmer.");
      if (request.farmerId && request.farmerId !== input.farmerId)
        conflict("This enquiry is linked to another farmer.");
      if (!intakePorts.booking)
        unavailable(
          "Member 1 booking intake is not connected. Your enquiry remains pending.",
        );
      const result = await intakePorts.booking.create(
        {
          ...input,
          enquiryId: request.id,
          originalRequestTimestamp: request.receivedAt.toISOString(),
        },
        tx,
      );
      if (intakePorts.linkSource)
        await intakePorts.linkSource(
          result.bookingId,
          request.id,
          request.receivedAt,
          tx,
        );
      const booking = await tx.booking.findUnique({
        where: { id: result.bookingId },
        include: { queueEntry_booking: true },
      });
      if (
        booking?.enquiryId !== request.id ||
        (booking.queueEntry_booking &&
          booking.queueEntry_booking.requestedAt.getTime() !==
            request.receivedAt.getTime())
      )
        conflict(
          "Booking intake did not preserve the enquiry source and request time.",
        );
      await tx.enquiry.update({
        where: { id: requestId },
        data: { farmerId: input.farmerId, status: "PROCESSED" },
      });
      await audit(tx, actor.id, "Enquiry", requestId, "request.converted", {
        bookingId: result.bookingId,
        receivedAt: request.receivedAt.toISOString(),
      });
      return result;
    },
    { isolationLevel: "Serializable" },
  );
}

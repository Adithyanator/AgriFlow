import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listbookings: Read = async (actor) =>
  (
    await db.booking.findMany({
      where:
        actor.role === "FARMER"
          ? { field: { farmer: { userId: actor.id } } }
          : {},
      include: {
        service: true,
        field: { include: { farmer: true } },
        group: true,
      },
    })
  ).map((b) =>
    row(b, b.field.farmer.name, b.status, {
      Farmer: b.field.farmer.name,
      Field: b.field.name,
      Service: b.service.name,
      Group: b.group?.name,
      Rate: b.appliedRentalRate
        ? "₹" + b.appliedRentalRate + "/" + b.service.unit
        : undefined,
      "Requested date": b.requestedDate.toISOString(),
      Area: b.estimatedArea + " ac",
      Duration: b.estimatedDuration + " h",
    }),
  );
export const listqueue: Read = async () =>
  (
    await db.queueEntry.findMany({
      include: {
        booking: { include: { field: { include: { farmer: true } } } },
      },
    })
  ).map((q) =>
    row(q, q.booking.field.farmer.name, q.booking.status, {
      Farmer: q.booking.field.farmer.name,
      "Requested at": q.requestedAt.toISOString(),
      Urgency: q.urgency,
      Weather: q.weatherReady ? "Ready" : "Waiting",
      Wait: q.estimatedMinutes
        ? q.estimatedMinutes + " min"
        : "Pending estimate",
      Priority: q.priority,
      "Override reason": q.overrideReason,
    }),
  );

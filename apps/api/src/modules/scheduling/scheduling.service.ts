import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listschedule: Read = async () =>
  (
    await db.resourceAllocation.findMany({
      where: { status: "ACTIVE" },
      include: {
        operator: { include: { user: true } },
        equipment: true,
        attachment: true,
      },
    })
  ).map((a) =>
    row(a, a.equipment.name, a.status, {
      Machine: a.equipment.name,
      Attachment: a.attachment?.name,
      Operator: a.operator.user.name,
      Start: a.scheduledStart.toISOString(),
      End: a.scheduledEnd.toISOString(),
    }),
  );
export const listoperators: Read = async () =>
  (
    await db.operatorAvailability.findMany({
      include: { operator: { include: { user: true } } },
    })
  ).map((a) =>
    row(a, a.operator.user.name, a.available ? "AVAILABLE" : "OFF", {
      Operator: a.operator.user.name,
      Start: a.startsAt.toISOString(),
      End: a.endsAt.toISOString(),
      Availability: a.available ? "Available" : "Off",
    }),
  );

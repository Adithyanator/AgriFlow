import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listbreakdowns: Read = async (actor) =>
  (
    await db.breakdown.findMany({
      where:
        actor.role === "OPERATOR"
          ? { reportedById: actor.id }
          : actor.role === "MECHANIC"
            ? { repairTask_breakdown: { some: { mechanicId: actor.id } } }
            : {},
      include: {
        equipment: true,
        repairTask_breakdown: {
          include: { mechanic: { select: { name: true } } },
        },
      },
    })
  ).map((b) =>
    row(b, b.equipment.name, b.status, {
      Machine: b.equipment.name,
      Reason: b.reason,
      Reported: b.reportedAt.toISOString(),
      Mechanic: b.repairTask_breakdown.map((t) => t.mechanic?.name).join(", "),
    }),
  );

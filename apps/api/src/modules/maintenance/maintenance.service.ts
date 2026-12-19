import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listmaintenance: Read = async (actor) =>
  (
    await db.repairTask.findMany({
      where: actor.role === "MECHANIC" ? { mechanicId: actor.id } : {},
      include: {
        maintenance: { include: { equipment: true, rule: true } },
        breakdown: { include: { equipment: true } },
        mechanic: { select: { name: true } },
        repairPartUsage_task: {
          include: { movement: { include: { part: true } } },
        },
      },
    })
  ).map((t) => {
    const e = t.maintenance?.equipment ?? t.breakdown?.equipment;
    return row(t, e?.name ?? "Task", t.status, {
      Machine: e?.name,
      Reason: t.breakdown?.reason ?? t.maintenance?.rule.description,
      "Due hours": t.maintenance?.dueHours.toString(),
      "Engine hours": e?.engineHours.toString(),
      Mechanic: t.mechanic?.name,
      Parts: t.repairPartUsage_task.map((p) => p.movement.part.name).join(", "),
    });
  });

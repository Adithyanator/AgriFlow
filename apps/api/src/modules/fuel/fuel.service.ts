import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listfuel: Read = async (actor) =>
  (
    await db.fuelLog.findMany({
      where:
        actor.role === "OPERATOR"
          ? { job: { allocation: { operator: { userId: actor.id } } } }
          : {},
      include: {
        equipment: true,
        job: {
          include: {
            allocation: { include: { operator: { include: { user: true } } } },
          },
        },
      },
    })
  ).map((f) =>
    row(f, f.equipment.name, "", {
      Machine: f.equipment.name,
      Operator: f.job.allocation.operator.user.name,
      Litres: String(f.liters),
      Cost: "₹" + f.cost,
      Date: f.filledAt.toISOString(),
    }),
  );

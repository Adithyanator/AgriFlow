import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listequipment: Read = async (actor) =>
  (
    await db.equipment.findMany({
      include: {
        type: {
          include: { service: { include: { rentalRate_service: true } } },
        },
        equipmentCompatibility_machine: { include: { attachment: true } },
        maintenanceRecord_equipment: true,
      },
    })
  ).map((e) =>
    row(e, e.name, e.status, {
      Machine: e.name,
      Registration: e.registration,
      Type: e.type.name,
      "Engine hours": String(e.engineHours),
      Attachments: e.equipmentCompatibility_machine
        .map((a) => a.attachment.name)
        .join(", "),
      "Service history": e.maintenanceRecord_equipment
        .map((m) => m.status + " · " + m.dueHours + " h")
        .join(", "),
      Rates:
        actor.role === "MECHANIC"
          ? undefined
          : e.type.service?.rentalRate_service
              .map((r) => "₹" + r.amount)
              .join(", "),
    }),
  );

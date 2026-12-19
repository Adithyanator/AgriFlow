import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listgroups: Read = async () =>
  (
    await db.farmerGroup.findMany({
      include: {
        farmerGroupMember_group: { include: { farmer: true } },
        groupRate_group: { include: { service: true } },
      },
    })
  ).map((g) =>
    row(g, g.name, "", {
      Group: g.name,
      Members: g.farmerGroupMember_group.map((m) => m.farmer.name).join(", "),
      "Agreed rates": g.groupRate_group
        .map((r) => r.service.name + " ₹" + r.rate + "/" + r.unit)
        .join(", "),
    }),
  );

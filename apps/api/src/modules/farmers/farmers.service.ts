import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listfarmers: Read = async () =>
  (
    await db.farmer.findMany({
      include: {
        village: { include: { district: true } },
        farmerGroupMember_farmer: { include: { group: true } },
        field_farmer: {
          include: { booking_field: { include: { service: true } } },
        },
      },
    })
  ).map((f) =>
    row(f, f.name, "", {
      Farmer: f.name,
      Phone: f.phone,
      Village: f.village.name,
      District: f.village.district.name,
      Groups: f.farmerGroupMember_farmer.map((m) => m.group.name).join(", "),
      Fields: f.field_farmer.map((x) => x.name).join(", "),
      Bookings: f.field_farmer
        .flatMap((x) =>
          x.booking_field.map((b) => b.service.name + " · " + b.status),
        )
        .join(", "),
      Outstanding: "Finance review pending",
    }),
  );
export const listvillages: Read = async () =>
  (await db.village.findMany({ include: { district: true } })).map((v) =>
    row(v, v.name, "", { Village: v.name, District: v.district.name }),
  );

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
    row(f, f.name, f.active ? "ACTIVE" : "ARCHIVED", {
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

import type { z } from "zod";
import { farmerInput } from "./farmers.validation.js";
import { audit, conflict, missing, phone } from "./operations.js";
export async function saveFarmer(
  input: z.infer<typeof farmerInput>,
  actorId: string,
  farmerId?: string,
) {
  return db.$transaction(
    async (tx) => {
      if (
        farmerId &&
        !(await tx.farmer.findUnique({ where: { id: farmerId } }))
      )
        missing("Farmer not found.");
      if (!(await tx.village.findUnique({ where: { id: input.villageId } })))
        missing("Village not found.");
      const variants = [input.phone, "+91" + input.phone, "91" + input.phone];
      const duplicate = await tx.farmer.findFirst({
        where: {
          phone: { in: variants },
          ...(farmerId ? { id: { not: farmerId } } : {}),
        },
      });
      if (duplicate)
        conflict(
          "A farmer with this phone already exists. Open the existing profile.",
        );
      const farmer = farmerId
        ? await tx.farmer.update({ where: { id: farmerId }, data: input })
        : await tx.farmer.create({ data: input });
      await audit(
        tx,
        actorId,
        "Farmer",
        farmer.id,
        farmerId ? "farmer.updated" : "farmer.created",
      );
      return farmer;
    },
    { isolationLevel: "Serializable" },
  );
}
export async function findByPhone(value: string) {
  const normalized = phone.parse(value);
  return db.farmer.findMany({
    where: {
      phone: { in: [normalized, "+91" + normalized, "91" + normalized] },
    },
    include: { village: true },
  });
}
export async function farmerProfile(farmerId: string) {
  const farmer = await db.farmer.findUnique({
    where: { id: farmerId },
    include: {
      village: { include: { district: true } },
      farmerGroupMember_farmer: { include: { group: true } },
      field_farmer: {
        include: {
          crop: true,
          season: true,
          conversion: true,
          booking_field: {
            include: {
              service: true,
              resourceAllocation_booking: { include: { job_allocation: true } },
            },
          },
        },
      },
      enquiry_farmer: { orderBy: { receivedAt: "desc" }, take: 100 },
    },
  });
  if (!farmer) missing("Farmer not found.");
  const activity = await db.auditLog.findMany({
    where: { entity: "Farmer", entityId: farmerId },
    select: { id: true, action: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { ...farmer, activity };
}

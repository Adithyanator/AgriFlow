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

import type { z } from "zod";
import { groupInput } from "./groups.validation.js";
import { audit, conflict, missing } from "../farmers/operations.js";
export async function saveGroup(
  input: z.infer<typeof groupInput>,
  actorId: string,
  groupId?: string,
) {
  return db.$transaction(
    async (tx) => {
      if (
        groupId &&
        !(await tx.farmerGroup.findUnique({ where: { id: groupId } }))
      )
        missing("Group not found.");
      if (
        (await tx.farmer.count({ where: { id: { in: input.memberIds } } })) !==
        input.memberIds.length
      )
        conflict("One or more farmers no longer exist.");
      if (
        input.representativeId &&
        !input.memberIds.includes(input.representativeId)
      )
        conflict("Representative must be a member of this group.");
      const group = groupId
        ? await tx.farmerGroup.update({
            where: { id: groupId },
            data: {
              name: input.name,
              villageId: input.villageId,
              representativeId: input.representativeId,
              contactNumber: input.contactNumber,
              notes: input.notes,
            },
          })
        : await tx.farmerGroup.create({
            data: {
              name: input.name,
              villageId: input.villageId,
              representativeId: input.representativeId,
              contactNumber: input.contactNumber,
              notes: input.notes,
            },
          });
      await tx.farmerGroupMember.deleteMany({
        where: { groupId: group.id, farmerId: { notIn: input.memberIds } },
      });
      await tx.farmerGroupMember.createMany({
        data: input.memberIds.map((farmerId) => ({
          farmerId,
          groupId: group.id,
        })),
        skipDuplicates: true,
      });
      await audit(tx, actorId, "FarmerGroup", group.id, "group.saved", {
        memberIds: input.memberIds,
      });
      return group;
    },
    { isolationLevel: "Serializable" },
  );
}

import { rateInput } from "./groups.validation.js";
export async function addRate(
  groupId: string,
  input: z.infer<typeof rateInput>,
  actorId: string,
) {
  return db.$transaction(
    async (tx) => {
      if (!(await tx.farmerGroup.findUnique({ where: { id: groupId } })))
        missing("Group not found.");
      const service = await tx.rentalService.findUnique({
        where: { id: input.serviceId },
      });
      if (!service) missing("Service not found.");
      const rate = await tx.groupRate.create({
        data: {
          groupId,
          serviceId: input.serviceId,
          unit: service.unit,
          rate: input.rate,
          validFrom: new Date(input.validFrom),
          validUntil: input.validUntil ? new Date(input.validUntil) : null,
        },
      });
      await audit(tx, actorId, "GroupRate", rate.id, "group.rate_added", {
        groupId,
        rate: input.rate,
      });
      return rate;
    },
    { isolationLevel: "Serializable" },
  );
}

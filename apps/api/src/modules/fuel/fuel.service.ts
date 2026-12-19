import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listfuel: Read = async (actor) =>
  (
    await db.fuelLog.findMany({
      where:
        actor.role === "OPERATOR"
          ? { OR: [{ operator: { userId: actor.id } }, { job: { allocation: { operator: { userId: actor.id } } } }] }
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
      Operator: f.job?.allocation.operator.user.name ?? "Machine fill",
      Litres: String(f.liters),
      Cost: "₹" + f.cost,
      Date: f.filledAt.toISOString(),
    }),
  );

import { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
import type { z } from "zod";
import { fuelInput } from "./fuel.validation.js";
import { audit, conflict } from "../farmers/operations.js";
import { getJob } from "../jobs/execution.js";
export const fuelCost = (liters: string, price: string) => {
  const quantity = new Prisma.Decimal(liters),
    rate = new Prisma.Decimal(price);
  if (quantity.lte(0) || rate.lt(0))
    conflict("Fuel quantity must be positive and price nonnegative.");
  const cost = quantity.mul(rate);
  if (cost.gte("100000000000000"))
    conflict("Fuel cost exceeds supported limit.");
  return cost.toFixed(2);
};
export async function recordFuel(
  input: z.infer<typeof fuelInput>,
  actor: Account,
) {
  return db.$transaction(
    async (tx) => {
      if (!['OWNER','OPERATOR'].includes(actor.role)) conflict('Fuel entry is not permitted for this role.');
      const job = input.jobId ? await getJob(tx, input.jobId, actor, true) : null;
      const equipment = await tx.equipment.findUnique({where:{id:input.equipmentId}});
      if(!equipment || equipment.isAttachment) conflict('Select a valid powered machine.');
      const operator = actor.role === 'OPERATOR' ? await tx.operator.findUnique({where:{userId:actor.id}}) : null;
      if(!job && actor.role === 'OPERATOR' && (!operator || !await tx.resourceAllocation.findFirst({where:{operatorId:operator.id,equipmentId:input.equipmentId,status:'ACTIVE'}}))) conflict('You can only fill machines currently assigned to you.');
      const cost = fuelCost(input.liters, input.pricePerLiter);
      const existing = await tx.fuelLog.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        if (
          existing.jobId !== (input.jobId ?? null) ||
          existing.equipmentId !== input.equipmentId ||
          !existing.liters.eq(input.liters) ||
          !existing.cost.eq(cost) ||
          !existing.pricePerLiter?.eq(input.pricePerLiter) ||
          (existing.meterReading?.toString() ?? null) !== (input.meterReading ? new Prisma.Decimal(input.meterReading).toString() : null) ||
          (existing.notes ?? '') !== (input.notes ?? '') ||
          existing.filledAt.toISOString() !==
            new Date(input.filledAt).toISOString()
        )
          conflict("Idempotency key was already used for different fuel data.");
        return existing;
      }
      if (job && !["ASSIGNED", "IN_PROGRESS", "PAUSED"].includes(job.status))
        conflict(
          "Fuel records are locked after work is submitted for confirmation.",
        );
      if (job && job.allocation.equipmentId !== input.equipmentId)
        conflict("Fuel must be logged against the assigned machine.");
      if (new Date(input.filledAt) > new Date())
        conflict("Fuel fill cannot be in the future.");
      const fuel = await tx.fuelLog.create({
        data: {
          idempotencyKey: input.idempotencyKey,
          pricePerLiter: input.pricePerLiter,
          operatorId: job?.allocation.operatorId ?? operator?.id,
          meterReading: input.meterReading, notes: input.notes,
          jobId: input.jobId,
          equipmentId: input.equipmentId,
          liters: input.liters,
          cost,
          filledAt: new Date(input.filledAt),
        },
      });
      await audit(tx, actor.id, "FuelLog", fuel.id, "fuel.recorded", {
        pricePerLiter: input.pricePerLiter,
        idempotencyKey: input.idempotencyKey,
      });
      return fuel;
    },
    { isolationLevel: "Serializable" },
  );
}

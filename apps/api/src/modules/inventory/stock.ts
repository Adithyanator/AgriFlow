import { z } from "zod";
import { id } from "@agriflow/shared";
import { Router } from "express";
import { authorize } from "../../middleware/auth.js";
import { db } from "../../lib/db.js";
import { ok } from "../../utils/http.js";
import {
  command,
  amount,
  owner,
  ensure,
  audit,
  lock,
} from "../finance/operations.js";
export const stock = Router();
const qty = z.coerce.number().int().min(1).max(1000000);
const name = z.string().trim().min(1).max(100);
export const register = z.strictObject({
  key: id,
  name,
  sku: name.transform((v) => v.toUpperCase()),
  minimum: z.coerce.number().int().min(0).max(1000000),
  typeId: id,
});
stock.get("/inventory/stock", authorize("inventory"), async (_req, res) => {
  const user = res.locals.account;
  const [types, parts, tasks] = await db.$transaction([
    db.equipmentType.findMany({ select: { id: true, name: true } }),
    db.sparePart.findMany({
      include: {
        partCompatibility_part: { include: { type: true } },
        stockMovement_part: {
          orderBy: { createdAt: "desc" },
          include: { repairPartUsage_movement: true },
        },
      },
    }),
    db.repairTask.findMany({
      where: {
        status: "IN_PROGRESS",
        ...(user.role === "OWNER" ? {} : { mechanicId: user.id }),
      },
      include: {
        maintenance: { include: { equipment: true } },
        breakdown: { include: { equipment: true } },
      },
    }),
  ]);
  ok(res, {
    types,
    tasks: tasks.map((t) => ({
      id: t.id,
      name:
        (t.maintenance?.equipment.name ?? t.breakdown?.equipment.name) +
        " · " +
        t.id.slice(0, 8),
      typeId: t.maintenance?.equipment.typeId ?? t.breakdown?.equipment.typeId,
    })),
    parts: parts.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      minimum: p.minimumStock,
      types: p.partCompatibility_part.map((c) => c.type),
      quantity: p.stockMovement_part.reduce((n, m) => n + m.quantity, 0),
      history: p.stockMovement_part.map((m) => ({
        id: m.id,
        quantity: m.quantity,
        unitCost: m.unitCost.toFixed(2),
        date: m.createdAt,
        taskId: m.repairPartUsage_movement?.taskId,
      })),
    })),
  });
});
stock.post(
  "/inventory",
  authorize("inventory", true),
  command(register, async (tx, user, p) => {
    owner(user);
    const part = await tx.sparePart.create({
      data: {
        id: p.key,
        sku: p.sku,
        name: p.name,
        minimumStock: p.minimum,
        partCompatibility_part: { create: { typeId: p.typeId } },
      },
    });
    await audit(tx, user, "SparePart", part.id, "inventory.register");
    return { id: part.id };
  }),
);
export const move = z.union([
  z.strictObject({ partId: id, key: id, quantity: qty, taskId: id }),
  z.strictObject({ partId: id, key: id, quantity: qty, unitCost: amount }),
]);
stock.post(
  "/inventory/move",
  authorize("inventory", true),
  command(move, async (tx, user, p) => {
    await lock(tx, "stock:" + p.key);
    const prior = await tx.stockMovement.findUnique({
      where: { id: p.key },
      include: { repairPartUsage_movement: true },
    });
    if (prior) {
      ensure(
        prior.actorId === user.id &&
          prior.partId === p.partId &&
          ("taskId" in p
            ? prior.repairPartUsage_movement?.taskId === p.taskId &&
              prior.quantity === -p.quantity
            : prior.quantity === p.quantity && prior.unitCost.eq(p.unitCost)),
        "Conflicting stock request.",
      );
      return { id: p.key };
    }
    await tx.$queryRaw`SELECT id FROM "SparePart" WHERE id=${p.partId}::uuid FOR UPDATE`;
    const base = { id: p.key, partId: p.partId, actorId: user.id };
    if ("taskId" in p) {
      await tx.$queryRaw`SELECT id FROM "RepairTask" WHERE id=${p.taskId}::uuid FOR UPDATE`;
      const task = await tx.repairTask.findFirstOrThrow({
        where: {
          id: p.taskId,
          status: "IN_PROGRESS",
          ...(user.role === "OWNER" ? {} : { mechanicId: user.id }),
        },
        include: {
          maintenance: { include: { equipment: true } },
          breakdown: { include: { equipment: true } },
        },
      });
      const machine = task.maintenance?.equipment ?? task.breakdown?.equipment;
      ensure(
        machine &&
          (await tx.partCompatibility.findFirst({
            where: { partId: p.partId, typeId: machine.typeId },
          })),
        "Part does not fit this machine.",
      );
      const sum = await tx.stockMovement.aggregate({
        where: { partId: p.partId },
        _sum: { quantity: true },
      });
      ensure((sum._sum.quantity ?? 0) >= p.quantity, "Insufficient stock.");
      const receipt = await tx.stockMovement.findFirstOrThrow({
        where: { partId: p.partId, kind: "RECEIPT" },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      await tx.stockMovement.create({
        data: {
          ...base,
          quantity: -p.quantity,
          kind: "CONSUMPTION",
          unitCost: receipt.unitCost,
          repairPartUsage_movement: { create: { taskId: p.taskId } },
        },
      });
      await tx.expense.create({
        data: {
          equipmentId: machine.id,
          amount: receipt.unitCost.times(p.quantity),
          incurredAt: new Date(),
          category: "Spare parts",
        },
      });
    } else {
      owner(user);
      await tx.stockMovement.create({
        data: {
          ...base,
          quantity: p.quantity,
          kind: "RECEIPT",
          unitCost: p.unitCost,
        },
      });
    }
    await audit(tx, user, "StockMovement", p.key, "inventory.move", { ...p });
    return { id: p.key };
  }),
);

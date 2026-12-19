import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../../app.js";
import { db } from "../../lib/db.js";
it.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "blocks a broken machine, reconciles stock, verifies without automatic release",
  async () => {
    const owner = request.agent(app),
      mech = request.agent(app);
    for (const [agent, alias] of [
      [owner, "owner"],
      [mech, "mechanic1"],
    ] as const)
      await agent
        .post("/api/v1/auth/login")
        .send({
          email: alias + "@demo.test",
          password: process.env.DEMO_PASSWORD,
        })
        .expect(200);
    const worker = await db.user.findUniqueOrThrow({
      where: { email: "mechanic1@demo.test" },
    });
    const type = await db.equipmentType.findFirstOrThrow();
    const equipmentId = randomUUID(),
      taskId = randomUUID(),
      partId = randomUUID(),
      breakdownId = randomUUID(),
      receipt = randomUUID(),
      key = randomUUID();
    const ids = [equipmentId, taskId, partId, breakdownId, receipt, key];
    const base = "/api/v1/";
    await db.equipment.create({
      data: {
        id: equipmentId,
        name: "Repair fixture",
        registration: equipmentId,
        typeId: type.id,
        status: "AVAILABLE",
        engineHours: 20,
      },
    });
    try {
      await owner
        .post(base + "breakdowns")
        .send({
          key: breakdownId,
          equipmentId,
          reason: "Test hydraulic loss",
          reportedAt: new Date().toISOString(),
        })
        .expect(200);
      await owner
        .post(base + "maintenance")
        .send({ key: taskId, breakdownId, mechanicId: worker.id })
        .expect(200);
      const task = (action: string, extra = {}) =>
        mech
          .post(base + "maintenance/task")
          .send({ taskId, key: randomUUID(), action, ...extra });
      await task("start").expect(200);
      await owner
        .post(base + "inventory")
        .send({
          key: partId,
          name: "Test filter",
          sku: partId,
          typeId: type.id,
          minimum: 2,
        })
        .expect(200);
      await owner
        .post(base + "inventory/move")
        .send({ key: receipt, partId, quantity: 10, unitCost: "12.25" })
        .expect(200);
      const consume = (quantity: number, k: string) =>
        mech
          .post(base + "inventory/move")
          .send({ key: k, partId, quantity, taskId });
      await Promise.all([
        consume(3, key).expect(200),
        consume(3, key).expect(200),
      ]);
      await consume(8, randomUUID()).expect(409);
      expect(
        (
          await db.stockMovement.aggregate({
            where: { partId },
            _sum: { quantity: true },
          })
        )._sum.quantity,
      ).toBe(7);
      await task("submit", { notes: "Filter replaced" }).expect(200);
      await owner
        .post(base + "maintenance/task")
        .send({
          key: randomUUID(),
          taskId,
          action: "rework",
          notes: "Leak still visible, tighten seal",
        })
        .expect(200);
      expect(
        (await db.repairTask.findUniqueOrThrow({ where: { id: taskId } }))
          .status,
      ).toBe("IN_PROGRESS");
      await task("submit", { notes: "Seal tightened and rechecked" }).expect(
        200,
      );
      await owner
        .post(base + "maintenance/task")
        .send({
          key: randomUUID(),
          taskId,
          action: "verify",
          notes: "Pressure tested",
          cost: "100",
        })
        .expect(200);
      expect(
        (
          await db.expense.aggregate({
            where: { equipmentId },
            _sum: { amount: true },
          })
        )._sum.amount?.toFixed(2),
      ).toBe("136.75");
      expect(
        (await db.equipment.findUniqueOrThrow({ where: { id: equipmentId } }))
          .status,
      ).toBe("BREAKDOWN");
    } finally {
      await db.$transaction([
        db.expense.deleteMany({ where: { equipmentId } }),
        db.repairPartUsage.deleteMany({ where: { taskId } }),
        db.stockMovement.deleteMany({ where: { partId } }),
        db.partCompatibility.deleteMany({ where: { partId } }),
        db.sparePart.deleteMany({ where: { id: partId } }),
        db.repairTask.deleteMany({ where: { id: taskId } }),
        db.breakdown.deleteMany({ where: { id: breakdownId } }),
        db.auditLog.deleteMany({ where: { entityId: { in: ids } } }),
        db.equipment.deleteMany({ where: { id: equipmentId } }),
      ]);
    }
  },
  20000,
);

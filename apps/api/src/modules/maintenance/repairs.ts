import { Router } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { ok } from "../../utils/http.js";
import { authorize } from "../../middleware/auth.js";
import {
  amount,
  audit,
  command,
  date,
  ensure,
  note,
  owner,
} from "../finance/operations.js";
import { createAllocationDisruptionAdapter } from "../scheduling/scheduling.service.js";
import { readProfiles, saveProfile } from "../fleet/fleet.profile.js";
export const repairs = Router();
repairs.get(
  "/maintenance/work",
  authorize("maintenance"),
  async (_req, res) => {
    const actor = res.locals.account,
      staff = actor.role === "OWNER";
    const tasks = await db.repairTask.findMany({
      where: staff ? {} : { mechanicId: actor.id },
      include: {
        maintenance: { include: { equipment: true, rule: true } },
        breakdown: { include: { equipment: true } },
        mechanic: { select: { name: true } },
        repairPartUsage_task: {
          include: { movement: { include: { part: true } } },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
    const equipment = staff
      ? await db.equipment.findMany({
          where: { status: { not: "RETIRED" } },
          select: {
            id: true,
            name: true,
            status: true,
            typeId: true,
            engineHours: true,
          },
        })
      : [];
    const mechanics = staff
      ? await db.user.findMany({
          where: { role: "MECHANIC", active: true },
          select: { id: true, name: true },
        })
      : [];
    const alerts = staff
      ? await db.maintenanceRecord.findMany({
          where: { status: "OPEN", repairTask_maintenance: { none: {} } },
          include: { equipment: true, rule: true },
        })
      : [];
    const faults = staff
      ? await db.breakdown.findMany({
          where: { status: "REPORTED", repairTask_breakdown: { none: {} } },
          include: { equipment: true },
        })
      : [];
    const rules = staff
      ? await db.maintenanceRule.findMany({ include: { type: true } })
      : [];
    ok(res, {
      equipment,
      mechanics,
      alerts,
      faults,
      rules,
      tasks: tasks.map((t) => ({
        id: t.id,
        status:
          t.status === "DONE"
            ? t.breakdown?.status === "RESOLVED" ||
              t.maintenance?.status === "DONE"
              ? "VERIFIED"
              : "REVIEW"
            : t.status,
        notes: t.notes,
        mechanic: t.mechanic?.name,
        equipment: t.breakdown?.equipment ?? t.maintenance?.equipment,
        reason: t.breakdown?.reason ?? t.maintenance?.rule.description,
        parts: t.repairPartUsage_task.map(
          (u) => u.movement.part.name + " × " + Math.abs(u.movement.quantity),
        ),
      })),
    });
  },
);
export const faultInput = z.strictObject({
  key: id,
  equipmentId: id,
  reason: note,
  reportedAt: date,
  expectedAvailableAt: date.optional(),
});
repairs.post(
  "/breakdowns",
  authorize("breakdowns", true),
  command(faultInput, async (tx, actor, p) => {
    owner(actor);
    ensure(
      p.reportedAt <= new Date() &&
        (!p.expectedAvailableAt || p.expectedAvailableAt > p.reportedAt),
      "Check fault and expected return times.",
    );
    await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id=${p.equipmentId}::uuid FOR UPDATE`;
    const e = await tx.equipment.findUniqueOrThrow({
      where: { id: p.equipmentId },
    });
    ensure(
      !["RETIRED", "BREAKDOWN"].includes(e.status),
      "Equipment already offline.",
    );
    const b = await tx.breakdown.create({
      data: {
        id: p.key,
        equipmentId: e.id,
        reason: p.reason,
        reportedAt: p.reportedAt,
        reportedById: actor.id,
        expectedAvailableAt: p.expectedAvailableAt,
      },
    });
    const result = await createAllocationDisruptionAdapter(actor).invalidate(
      {
        equipmentId: e.id,
        reason: b.reason,
        unavailableFrom: b.reportedAt.toISOString(),
        breakdownId: b.id,
      },
      tx,
    );
    return { breakdownId: b.id, ...result };
  }),
);
export const assign = z
  .strictObject({
    key: id,
    mechanicId: id,
    breakdownId: id.optional(),
    maintenanceId: id.optional(),
    equipmentId: id.optional(),
    ruleId: id.optional(),
  })
  .refine(
    (p) =>
      Number(!!p.breakdownId) +
        Number(!!p.maintenanceId) +
        Number(!!p.equipmentId) ===
        1 && !!p.equipmentId === !!p.ruleId,
    "Select one service or breakdown.",
  );
repairs.post(
  "/maintenance",
  authorize("maintenance", true),
  command(assign, async (tx, actor, p) => {
    owner(actor);
    await tx.user.findFirstOrThrow({
      where: { id: p.mechanicId, role: "MECHANIC", active: true },
    });
    let maintenanceId = p.maintenanceId;
    if (p.equipmentId) {
      await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id=${p.equipmentId}::uuid FOR UPDATE`;
      const e = await tx.equipment.findUniqueOrThrow({
        where: { id: p.equipmentId },
      });
      ensure(
        !["RETIRED", "BREAKDOWN", "MAINTENANCE"].includes(e.status),
        "Choose an active machine.",
      );
      const rule = await tx.maintenanceRule.findFirstOrThrow({
        where: { id: p.ruleId, typeId: e.typeId },
      });
      const open = await tx.maintenanceRecord.findFirst({
        where: { equipmentId: e.id, ruleId: rule.id, status: { not: "DONE" } },
      });
      ensure(!open, "Assign the existing service alert.");
      maintenanceId = (
        await tx.maintenanceRecord.create({
          data: { equipmentId: e.id, ruleId: rule.id, dueHours: e.engineHours },
        })
      ).id;
    }
    if (maintenanceId) {
      const record = await tx.maintenanceRecord.findUniqueOrThrow({
        where: { id: maintenanceId },
        include: { equipment: true },
      });
      ensure(
        !["BREAKDOWN", "RETIRED"].includes(record.equipment.status),
        "Resolve equipment status first.",
      );
      ensure(
        (
          await tx.maintenanceRecord.updateMany({
            where: {
              id: maintenanceId,
              status: "OPEN",
              repairTask_maintenance: { none: {} },
            },
            data: { status: "ASSIGNED" },
          })
        ).count,
        "Service already assigned.",
      );
      await createAllocationDisruptionAdapter(actor).invalidate(
        {
          equipmentId: record.equipmentId,
          reason: "Scheduled service",
          maintenanceId,
          unavailableFrom: new Date().toISOString(),
        },
        tx,
      );
    } else
      ensure(
        (
          await tx.breakdown.updateMany({
            where: {
              id: p.breakdownId,
              status: "REPORTED",
              repairTask_breakdown: { none: {} },
            },
            data: { status: "ASSIGNED" },
          })
        ).count,
        "Fault already assigned.",
      );
    const task = await tx.repairTask.create({
      data: {
        id: p.key,
        maintenanceId,
        breakdownId: p.breakdownId,
        mechanicId: p.mechanicId,
        status: "ASSIGNED",
      },
    });
    await audit(tx, actor, "RepairTask", task.id, "repair.assigned", {
      mechanicId: p.mechanicId,
    });
    return { id: task.id };
  }),
);
export const transition = z.discriminatedUnion("action", [
  z.strictObject({ key: id, taskId: id, action: z.literal("start") }),
  z.strictObject({
    key: id,
    taskId: id,
    action: z.literal("submit"),
    notes: note,
  }),
  z.strictObject({
    key: id,
    taskId: id,
    action: z.literal("rework"),
    notes: note,
  }),
  z.strictObject({
    key: id,
    taskId: id,
    action: z.literal("verify"),
    cost: amount,
    notes: note,
  }),
]);
repairs.post(
  "/maintenance/task",
  authorize("maintenance", true),
  command(transition, async (tx, actor, p) => {
    await tx.$queryRaw`SELECT id FROM "RepairTask" WHERE id=${p.taskId}::uuid FOR UPDATE`;
    const t = await tx.repairTask.findFirstOrThrow({
      where: {
        id: p.taskId,
        ...(actor.role === "OWNER" ? {} : { mechanicId: actor.id }),
      },
      include: { maintenance: true, breakdown: true },
    });
    const equipmentId = t.maintenance?.equipmentId ?? t.breakdown?.equipmentId;
    ensure(equipmentId, "Missing equipment.");
    if (p.action === "start") {
      ensure(t.status === "ASSIGNED", "Task must be assigned.");
      await tx.repairTask.update({
        where: { id: t.id },
        data: { status: "IN_PROGRESS" },
      });
      if (t.breakdownId)
        await tx.breakdown.update({
          where: { id: t.breakdownId },
          data: { status: "IN_REPAIR" },
        });
      if (t.maintenanceId)
        await tx.maintenanceRecord.update({
          where: { id: t.maintenanceId },
          data: { status: "IN_PROGRESS" },
        });
    } else if (p.action === "submit") {
      ensure(t.status === "IN_PROGRESS", "Start the task first.");
      await tx.repairTask.update({
        where: { id: t.id },
        data: { status: "DONE", notes: p.notes },
      });
    } else if (p.action === "rework") {
      owner(actor);
      ensure(
        t.status === "DONE",
        "Mechanic completion required before requesting rework.",
      );
      await tx.repairTask.update({
        where: { id: t.id },
        data: { status: "IN_PROGRESS", notes: p.notes },
      });
    } else {
      owner(actor);
      ensure(t.status === "DONE" && t.notes, "Mechanic completion required.");
      await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id=${equipmentId}::uuid FOR UPDATE`;
      const e = await tx.equipment.findUniqueOrThrow({
        where: { id: equipmentId },
      });
      if (t.breakdownId)
        ensure(
          (
            await tx.breakdown.updateMany({
              where: { id: t.breakdownId, status: "IN_REPAIR" },
              data: { status: "RESOLVED" },
            })
          ).count,
          "Repair already verified.",
        );
      if (t.maintenanceId) {
        ensure(
          (
            await tx.maintenanceRecord.updateMany({
              where: { id: t.maintenanceId, status: "IN_PROGRESS" },
              data: {
                status: "DONE",
                performedHours: e.engineHours,
                performedAt: new Date(),
              },
            })
          ).count,
          "Service already verified.",
        );
        const profile = (await readProfiles(tx)).get(e.id);
        if (profile?.intervalHours) {
          const { code, ...values } = profile;
          await saveProfile(
            tx,
            e.id,
            code,
            { ...values, lastServiceHours: e.engineHours.toFixed() },
            true,
          );
        }
      }
      if (p.cost !== "0.00")
        await tx.expense.create({
          data: {
            equipmentId,
            category: "Repair labour",
            amount: p.cost,
            incurredAt: new Date(),
          },
        });
    }
    await audit(tx, actor, "RepairTask", t.id, "repair." + p.action, { ...p });
    return { id: t.id };
  }),
);

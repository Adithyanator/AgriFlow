import type { EquipmentStatus } from "@agriflow/shared";
import type { Prisma } from "@prisma/client";
import { intervalsOverlap } from "../scheduling/scheduling-engine.js";
import { HttpError } from "../../utils/http.js";
import { availabilitySchema } from "./fleet.validation.js";

type Slot = { scheduledStart: Date; scheduledEnd: Date };
type Window = { start: Date; end: Date };

export function exclusionReasons(
  status: EquipmentStatus,
  slots: Slot[],
  window: Window,
) {
  const reasons: string[] = [];
  if (
    status === "RETIRED" ||
    status === "BREAKDOWN" ||
    status === "MAINTENANCE"
  )
    reasons.push(status);
  if (
    slots.some((s) =>
      intervalsOverlap(
        window.start,
        window.end,
        s.scheduledStart,
        s.scheduledEnd,
      ),
    )
  )
    reasons.push("ALLOCATION_CONFLICT");
  // A stale assignment flag without a backing interval is unsafe to dispatch.
  if ((status === "IN_USE" || status === "RESERVED") && !slots.length)
    reasons.push("MISSING_ALLOCATION");
  return reasons;
}

// Read only. The scheduler owns locking, operator checks, buffers and final reservation.
export async function checkAvailability(
  tx: Prisma.TransactionClient,
  input: unknown,
) {
  const { equipmentId, attachmentId, start, end } =
    availabilitySchema.parse(input);
  const window = { start: new Date(start), end: new Date(end) };
  const ids = attachmentId ? [equipmentId, attachmentId] : [equipmentId];
  const active = {
    where: { status: "ACTIVE" as const },
    select: { scheduledStart: true, scheduledEnd: true },
  };
  const equipment = await tx.equipment.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      typeId: true,
      status: true,
      isAttachment: true,
      resourceAllocation_equipment: active,
      resourceAllocation_attachment: active,
      equipmentCompatibility_machine: { select: { attachmentId: true } },
      maintenanceRecord_equipment: {
        where: {
          OR: [
            { status: "IN_PROGRESS" },
            { repairTask_maintenance: { some: { status: "IN_PROGRESS" } } },
          ],
        },
        select: { id: true },
        take: 1,
      },
      breakdown_equipment: {
        where: { status: { not: "RESOLVED" } },
        select: { id: true },
        take: 1,
      },
    },
  });
  const machine = equipment.find((e) => e.id === equipmentId);
  const attachment = equipment.find((e) => e.id === attachmentId);
  if (!machine || (attachmentId && !attachment))
    throw new HttpError(404, "NOT_FOUND", "Equipment not found.");
  const reasons = new Set<string>();
  if (machine.isAttachment) reasons.add("PRIMARY_MACHINE_REQUIRED");
  if (
    attachment &&
    (!attachment.isAttachment ||
      !machine.equipmentCompatibility_machine.some(
        (p) => p.attachmentId === attachment.id,
      ))
  )
    reasons.add("INCOMPATIBLE_ATTACHMENT");
  const resources = equipment.map((e) => {
    const blocked = exclusionReasons(
      e.status,
      [...e.resourceAllocation_equipment, ...e.resourceAllocation_attachment],
      window,
    );
    if (
      e.maintenanceRecord_equipment.length &&
      !blocked.includes("MAINTENANCE")
    )
      blocked.push("MAINTENANCE");
    if (e.breakdown_equipment.length && !blocked.includes("BREAKDOWN"))
      blocked.push("BREAKDOWN");
    for (const reason of blocked) reasons.add(reason);
    return {
      id: e.id,
      typeId: e.typeId,
      status: e.status,
      isAttachment: e.isAttachment,
      reasons: blocked,
    };
  });
  return {
    equipmentId,
    attachmentId: attachmentId ?? null,
    start: window.start.toISOString(),
    end: window.end.toISOString(),
    available: !reasons.size,
    reasons: [...reasons],
    resources,
  };
}

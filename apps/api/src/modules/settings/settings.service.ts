import type { Prisma } from "@prisma/client";
import type { Account, UpdateSettingInput } from "@agriflow/shared";
import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { recalculateQueue } from "../bookings/queue-engine.js";

export const listsettings: Read = async () =>
  (await db.systemSetting.findMany({ orderBy: { key: "asc" } })).map((s) =>
    row(s, s.key, "", {
      Setting: s.key,
      Value: JSON.stringify(s.value),
      Description: s.description,
    }),
  );

export async function listSettingsDetailed() {
  return (await db.systemSetting.findMany({ orderBy: { key: "asc" } })).map(
    (s) => ({
      id: s.id,
      key: s.key,
      value: s.value,
      description: s.description,
      updatedAt: s.updatedAt.toISOString(),
    }),
  );
}

export async function upsertSetting(input: UpdateSettingInput, actor: Account) {
  return db.$transaction(async (tx) => {
    const existing = await tx.systemSetting.findUnique({
      where: { key: input.key },
    });
    const saved = await tx.systemSetting.upsert({
      where: { key: input.key },
      update: {
        value: input.value as Prisma.InputJsonValue,
        ...(input.description ? { description: input.description } : {}),
      },
      create: {
        key: input.key,
        value: input.value as Prisma.InputJsonValue,
        description: input.description ?? "Configured by owner",
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SETTING_UPDATED",
        entity: "SystemSetting",
        entityId: saved.id,
        reason: input.reason ?? `Updated ${input.key}`,
        payload: {
          key: input.key,
          previousValue: existing?.value ?? null,
          newValue: input.value as Prisma.InputJsonValue,
        },
      },
    });

    if (input.key.startsWith("queue.")) {
      await recalculateQueue(tx);
    }

    return {
      id: saved.id,
      key: saved.key,
      value: saved.value,
      description: saved.description,
    };
  });
}

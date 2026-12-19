import { Prisma } from "@prisma/client";
import { HttpError } from "../../utils/http.js";

type Reading = {
  equipmentId: string;
  startMeter: Prisma.Decimal;
  endMeter: Prisma.Decimal;
  startedAt: Date;
};
type LockedMachine = {
  id: string;
  engineHours: Prisma.Decimal;
  isAttachment: boolean;
  status: string;
};

// The caller already holds job locks and has excluded retries. Never start a second transaction.
export async function applyVerifiedMeters(
  tx: Prisma.TransactionClient,
  readings: Reading[],
) {
  const ids = [...new Set(readings.map((r) => r.equipmentId))];
  const machines = await tx.$queryRaw<
    LockedMachine[]
  >`SELECT id,"engineHours","isAttachment",status::text FROM "Equipment"
    WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR UPDATE`;
  const current = new Map(machines.map((m) => [m.id, m]));
  const finalMeters = new Map<string, Prisma.Decimal>();
  for (const r of [...readings].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  )) {
    const machine = current.get(r.equipmentId);
    if (
      !machine ||
      machine.isAttachment ||
      ["RETIRED", "MAINTENANCE", "BREAKDOWN"].includes(machine.status)
    )
      throw new HttpError(
        409,
        "INVALID_MACHINE",
        "The assigned machine cannot record verified usage.",
      );
    const known = finalMeters.get(r.equipmentId) ?? machine.engineHours;
    if (known.gt(r.startMeter) || r.endMeter.lt(r.startMeter))
      throw new HttpError(
        409,
        "METER_CONFLICT",
        "The job readings conflict with the current machine meter.",
      );
    finalMeters.set(machine.id, r.endMeter);
  }
  // Each locked machine receives one absolute reading, even in a multi-job batch.
  const changes = [...finalMeters].filter(
    ([id, value]) => !current.get(id)?.engineHours.eq(value),
  );
  if (changes.length) {
    const rows = changes.map(
      ([id, value]) => Prisma.sql`(${id}::uuid, ${value}::numeric)`,
    );
    await tx.$executeRaw`UPDATE "Equipment" AS e
      SET "engineHours"=reading.hours, "updatedAt"=clock_timestamp()
      FROM (VALUES ${Prisma.join(rows)}) AS reading(id,hours)
      WHERE e.id=reading.id`;
  }
}

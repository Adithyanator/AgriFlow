import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import type { RainfallInput } from "@agriflow/shared";
export async function record(input: RainfallInput, userId: string) {
  return db.rainfallRecord.create({
    data: { ...input, recordedById: userId },
    select: { id: true },
  });
}
export const listweather: Read = async () =>
  (
    await db.rainfallRecord.findMany({
      include: { village: true, recordedBy: { select: { name: true } } },
    })
  ).map((r) =>
    row(r, r.village.name, "", {
      Village: r.village.name,
      Rainfall: r.millimeters + " mm",
      "Measured at": r.measuredAt.toISOString(),
      "Recorded by": r.recordedBy.name,
    }),
  );

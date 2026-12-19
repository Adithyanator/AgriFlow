import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listfields: Read = async (actor) =>
  (
    await db.field.findMany({
      where: actor.role === "FARMER" ? { farmer: { userId: actor.id } } : {},
      include: {
        farmer: true,
        village: true,
        crop: true,
        season: true,
        conversion: true,
      },
    })
  ).map((f) =>
    row(f, f.name, f.crop.name, {
      Field: f.name,
      Farmer: f.farmer.name,
      Village: f.village.name,
      Crop: f.crop.name,
      Season: f.season.name,
      Area: f.area + " " + f.unit,
      Acres: f.areaInAcres?.toString() ?? "Conversion review required",
    }),
  );

import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { fieldInput, conversionInput } from "./fields.validation.js";
import { audit, conflict, missing } from "../farmers/operations.js";
export async function convertLand(
  input: z.infer<typeof conversionInput>,
  tx: Prisma.TransactionClient = db,
) {
  const village = await tx.village.findUnique({
    where: { id: input.villageId },
  });
  if (!village) missing("Village not found.");
  if (input.unit === "ACRE")
    return {
      conversionId: null,
      acresPerUnit: "1",
      areaInAcres: new Prisma.Decimal(input.area).toFixed(4),
      illustrative: false,
    };
  const rule = await tx.landConversionRule.findFirst({
    where: {
      districtId: village.districtId,
      unit: input.unit,
      validFrom: { lte: new Date() },
    },
    orderBy: { validFrom: "desc" },
  });
  if (!rule || rule.acresPerUnit.lte(0))
    conflict(
      "No valid conversion rule configured for this district and unit. Ask the owner to configure one.",
    );
  const acres = new Prisma.Decimal(input.area).mul(rule.acresPerUnit);
  if (acres.gte("1000000000000"))
    conflict("Converted acreage exceeds the supported limit.");
  return {
    conversionId: rule.id,
    acresPerUnit: rule.acresPerUnit.toString(),
    areaInAcres: acres.toFixed(4),
    illustrative: rule.illustrative,
  };
}
export async function fieldOptions() {
  const [farmers, villages, crops, seasons] = await Promise.all([
    db.farmer.findMany({
      select: { id: true, name: true, phone: true, villageId: true },
      orderBy: { name: "asc" },
    }),
    db.village.findMany({
      include: { district: true },
      orderBy: { name: "asc" },
    }),
    db.crop.findMany(),
    db.season.findMany(),
  ]);
  return { farmers, villages, crops, seasons };
}
export async function saveField(
  input: z.infer<typeof fieldInput>,
  actorId: string,
  fieldId?: string,
) {
  return db.$transaction(
    async (tx) => {
      const existing = fieldId
        ? await tx.field.findUnique({
            where: { id: fieldId },
            include: { _count: { select: { booking_field: true } } },
          })
        : null;
      if (fieldId && !existing) missing("Field not found.");
      if (
        existing?._count.booking_field &&
        (existing.farmerId !== input.farmerId ||
          existing.unit !== input.unit ||
          !existing.area.eq(input.area) ||
          existing.villageId !== input.villageId)
      )
        conflict(
          "Booked field ownership and measurement are historical. Register a new field for changed boundaries.",
        );
      if (!(await tx.farmer.findUnique({ where: { id: input.farmerId } })))
        missing("Farmer not found.");
      const conversion = await convertLand(input, tx);
      const data = {
        ...input,
        acresPerUnit: existing?._count.booking_field
          ? existing.acresPerUnit
          : conversion.acresPerUnit,
        areaInAcres: existing?._count.booking_field
          ? existing.areaInAcres
          : conversion.areaInAcres,
        conversionId: existing?._count.booking_field
          ? existing.conversionId
          : conversion.conversionId,
      };
      const field = fieldId
        ? await tx.field.update({ where: { id: fieldId }, data })
        : await tx.field.create({ data });
      await audit(
        tx,
        actorId,
        "Field",
        field.id,
        fieldId ? "field.updated" : "field.created",
        conversion,
      );
      return { ...field, conversion };
    },
    { isolationLevel: "Serializable" },
  );
}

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
      Acres:
        f.unit === "ACRE"
          ? String(f.area)
          : f.conversion?.acresPerUnit.mul(f.area).toFixed(2),
    }),
  );

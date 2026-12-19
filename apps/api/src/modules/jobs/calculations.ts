import { Prisma } from "@prisma/client";
import { conflict } from "../farmers/operations.js";
export function usage(
  start: string,
  end: string,
  approvedEngineHours: string,
  area: string,
  rate: string,
  unit: string,
) {
  const meteredHours = new Prisma.Decimal(end).minus(start);
  const adjustment = new Prisma.Decimal(approvedEngineHours);
  if (meteredHours.lt(0)) conflict("End meter cannot be below start meter.");
  if (adjustment.lt(0) || adjustment.gt(meteredHours))
    conflict("Approved engine downtime cannot exceed metered hours.");
  if (new Prisma.Decimal(area).lte(0))
    conflict("Actual acreage must be positive.");
  const billableHours = meteredHours.minus(adjustment);
  if (!["HOUR", "ACRE"].includes(unit))
    conflict("Field jobs support hourly and acreage rates only.");
  return {
    meteredHours: meteredHours.toFixed(4),
    nonBillableHours: adjustment.toFixed(4),
    billableHours: billableHours.toFixed(4),
    estimatedCharge: new Prisma.Decimal(rate)
      .mul(unit === "HOUR" ? billableHours : area)
      .toFixed(2),
  };
}
export function overlaps(
  start: Date,
  end: Date,
  intervals: { startedAt: Date; endedAt: Date | null }[],
) {
  return intervals.some(
    (d) =>
      start < (d.endedAt ?? new Date(8640000000000000)) && end > d.startedAt,
  );
}

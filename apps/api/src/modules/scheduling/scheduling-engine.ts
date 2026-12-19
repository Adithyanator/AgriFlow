export type Interval = { start: Date; end: Date };

/**
 * Mandatory conflict rule:
 * Two half-open intervals [aStart, aEnd) and [bStart, bEnd) conflict when:
 * newStart < existingEnd AND newEnd > existingStart
 */
export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return (
    aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime()
  );
}

export function addMinutesDate(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

export function buildTravelLookup(
  rows: Array<{ originId: string; destinationId: string; minutes: number }>,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(`${r.originId}:${r.destinationId}`, r.minutes);
    // Symmetric fallback if reverse entry not explicitly present
    const revKey = `${r.destinationId}:${r.originId}`;
    if (!map.has(revKey)) {
      map.set(revKey, r.minutes);
    }
  }
  return map;
}

export function getTravelMinutes(
  lookup: Map<string, number>,
  fromVillageId: string | null | undefined,
  toVillageId: string,
  defaultMinutes: number,
): number {
  if (!fromVillageId) return 0;
  if (fromVillageId === toVillageId) return 0;
  return lookup.get(`${fromVillageId}:${toVillageId}`) ?? defaultMinutes;
}

export function checkAllocationConflicts(params: {
  start: Date;
  end: Date;
  machineId: string;
  attachmentId: string | null;
  operatorId: string;
  targetVillageId: string;
  activeAllocations: Array<{
    id: string;
    equipmentId: string;
    attachmentId: string | null;
    operatorId: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    villageId: string;
  }>;
  travelLookup: Map<string, number>;
  defaultTravelMinutes: number;
  ignoreAllocationId?: string;
}): Array<{
  kind: "MACHINE" | "ATTACHMENT" | "OPERATOR" | "TRAVEL_BUFFER";
  allocationId: string;
  message: string;
}> {
  const conflicts: Array<{
    kind: "MACHINE" | "ATTACHMENT" | "OPERATOR" | "TRAVEL_BUFFER";
    allocationId: string;
    message: string;
  }> = [];

  for (const a of params.activeAllocations) {
    if (params.ignoreAllocationId && a.id === params.ignoreAllocationId) {
      continue;
    }

    const usesMachine =
      a.equipmentId === params.machineId || a.attachmentId === params.machineId;
    const usesAttachment =
      Boolean(params.attachmentId) &&
      (a.equipmentId === params.attachmentId ||
        a.attachmentId === params.attachmentId);
    const usesOperator = a.operatorId === params.operatorId;

    if (!usesMachine && !usesAttachment && !usesOperator) continue;

    // Exact overlap check first
    if (
      intervalsOverlap(
        params.start,
        params.end,
        a.scheduledStart,
        a.scheduledEnd,
      )
    ) {
      if (usesMachine) {
        conflicts.push({
          kind: "MACHINE",
          allocationId: a.id,
          message: `Machine already allocated (${a.scheduledStart.toISOString()} – ${a.scheduledEnd.toISOString()}).`,
        });
      }
      if (usesAttachment) {
        conflicts.push({
          kind: "ATTACHMENT",
          allocationId: a.id,
          message: `Attachment already allocated (${a.scheduledStart.toISOString()} – ${a.scheduledEnd.toISOString()}).`,
        });
      }
      if (usesOperator) {
        conflicts.push({
          kind: "OPERATOR",
          allocationId: a.id,
          message: `Operator already assigned (${a.scheduledStart.toISOString()} – ${a.scheduledEnd.toISOString()}).`,
        });
      }
      continue;
    }

    // Travel buffer check between different villages
    const bufferMinutes = getTravelMinutes(
      params.travelLookup,
      a.villageId,
      params.targetVillageId,
      params.defaultTravelMinutes,
    );
    if (bufferMinutes > 0) {
      const paddedStart = addMinutesDate(a.scheduledStart, -bufferMinutes);
      const paddedEnd = addMinutesDate(a.scheduledEnd, bufferMinutes);
      if (intervalsOverlap(params.start, params.end, paddedStart, paddedEnd)) {
        conflicts.push({
          kind: "TRAVEL_BUFFER",
          allocationId: a.id,
          message: `Needs ${bufferMinutes} min travel buffer between villages around ${a.scheduledStart.toISOString()} – ${a.scheduledEnd.toISOString()}.`,
        });
      }
    }
  }

  return conflicts;
}

export function isOperatorUnavailable(
  start: Date,
  end: Date,
  blocks: Array<{ startsAt: Date; endsAt: Date; available: boolean }>,
): boolean {
  return blocks.some(
    (b) => !b.available && intervalsOverlap(start, end, b.startsAt, b.endsAt),
  );
}

export function hasMatchingShift(
  start: Date,
  end: Date,
  blocks: Array<{ startsAt: Date; endsAt: Date; available: boolean }>,
): boolean {
  const availableBlocks = blocks.filter((b) => b.available);
  if (!availableBlocks.length) return true; // If no explicit shifts defined, allow default scheduling
  return availableBlocks.some(
    (b) =>
      b.startsAt.getTime() <= start.getTime() &&
      b.endsAt.getTime() >= end.getTime(),
  );
}

export function scoreCombination(params: {
  travelBufferMinutes: number;
  engineHours: number;
  operatorWorkloadCount: number;
  hasExplicitShiftMatch: boolean;
  startShiftMinutes: number;
}): number {
  let score = 100;
  // Penalize travel time between villages
  score -= Math.min(35, params.travelBufferMinutes * 0.5);
  // Slightly prefer lower-hour machines for balanced wear
  score -= Math.min(15, params.engineHours / 100);
  // Prefer less loaded operators
  score -= Math.min(20, params.operatorWorkloadCount * 5);
  // Reward explicit shift alignment
  if (params.hasExplicitShiftMatch) score += 5;
  // Penalize pushing start time later than preferred
  score -= Math.min(25, params.startShiftMinutes / 30);
  return Math.max(0, Math.min(100, Math.round(score * 10) / 10));
}

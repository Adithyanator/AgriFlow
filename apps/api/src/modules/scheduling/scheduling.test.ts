import { expect, it, describe } from "vitest";
import { can, Role } from "@agriflow/shared";
import {
  listSchema,
  breakdownDisruptionSchema,
} from "./scheduling.validation.js";
import {
  buildTravelLookup,
  checkAllocationConflicts,
  hasMatchingShift,
  intervalsOverlap,
  isOperatorUnavailable,
  scoreCombination,
} from "./scheduling-engine.js";

it("schedule restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "schedule"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

it("operators restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "operators"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

describe("scheduling conflict detection and buffers", () => {
  const t = (h: number, m = 0) => new Date(Date.UTC(2026, 6, 10, h, m));
  const travelLookup = buildTravelLookup([
    { originId: "v1", destinationId: "v2", minutes: 45 },
  ]);

  const baseAlloc = {
    id: "a1",
    equipmentId: "m1",
    attachmentId: "att1",
    operatorId: "op1",
    scheduledStart: t(9),
    scheduledEnd: t(11),
    villageId: "v1",
  };

  it("detects overlapping half-open intervals and allows touching slots", () => {
    expect(intervalsOverlap(t(10), t(12), t(9), t(11))).toBe(true);
    expect(intervalsOverlap(t(8), t(12), t(9), t(11))).toBe(true);
    expect(intervalsOverlap(t(11), t(13), t(9), t(11))).toBe(false);
    expect(intervalsOverlap(t(7), t(9), t(9), t(11))).toBe(false);
  });

  it("rejects machine, attachment, cross-column, and operator overlaps", () => {
    expect(
      checkAllocationConflicts({
        start: t(10),
        end: t(12),
        machineId: "m1",
        attachmentId: null,
        operatorId: "op2",
        targetVillageId: "v1",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }).some((c) => c.kind === "MACHINE"),
    ).toBe(true);

    expect(
      checkAllocationConflicts({
        start: t(10),
        end: t(12),
        machineId: "m2",
        attachmentId: "att1",
        operatorId: "op2",
        targetVillageId: "v1",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }).some((c) => c.kind === "ATTACHMENT"),
    ).toBe(true);

    // Cross-column: using m1 as attachment
    expect(
      checkAllocationConflicts({
        start: t(10),
        end: t(12),
        machineId: "m2",
        attachmentId: "m1",
        operatorId: "op2",
        targetVillageId: "v1",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }).some((c) => c.kind === "MACHINE" || c.kind === "ATTACHMENT"),
    ).toBe(true);

    expect(
      checkAllocationConflicts({
        start: t(10),
        end: t(12),
        machineId: "m2",
        attachmentId: null,
        operatorId: "op1",
        targetVillageId: "v1",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }).some((c) => c.kind === "OPERATOR"),
    ).toBe(true);
  });

  it("enforces village travel buffers between different villages", () => {
    // Same village touching slot is allowed
    expect(
      checkAllocationConflicts({
        start: t(11),
        end: t(13),
        machineId: "m1",
        attachmentId: null,
        operatorId: "op2",
        targetVillageId: "v1",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }),
    ).toHaveLength(0);

    // Different village (45 min travel) with only 20 min gap must conflict
    expect(
      checkAllocationConflicts({
        start: t(11, 20),
        end: t(13),
        machineId: "m1",
        attachmentId: null,
        operatorId: "op2",
        targetVillageId: "v2",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }).some((c) => c.kind === "TRAVEL_BUFFER"),
    ).toBe(true);

    // Different village with 60 min gap is valid
    expect(
      checkAllocationConflicts({
        start: t(12),
        end: t(14),
        machineId: "m1",
        attachmentId: null,
        operatorId: "op2",
        targetVillageId: "v2",
        activeAllocations: [baseAlloc],
        travelLookup,
        defaultTravelMinutes: 30,
      }),
    ).toHaveLength(0);
  });

  it("evaluates operator unavailability and shift coverage", () => {
    const blocks = [
      { startsAt: t(6), endsAt: t(18), available: true },
      { startsAt: t(12), endsAt: t(14), available: false },
    ];
    expect(isOperatorUnavailable(t(11), t(13), blocks)).toBe(true);
    expect(isOperatorUnavailable(t(8), t(11), blocks)).toBe(false);
    expect(hasMatchingShift(t(8), t(11), blocks)).toBe(true);
    expect(hasMatchingShift(t(5), t(8), blocks)).toBe(false);
  });

  it("ranks same-village, low-hour, less-loaded combinations higher", () => {
    const best = scoreCombination({
      travelBufferMinutes: 0,
      engineHours: 200,
      operatorWorkloadCount: 0,
      hasExplicitShiftMatch: true,
      startShiftMinutes: 0,
    });
    const worse = scoreCombination({
      travelBufferMinutes: 45,
      engineHours: 900,
      operatorWorkloadCount: 3,
      hasExplicitShiftMatch: false,
      startShiftMinutes: 180,
    });
    expect(best).toBeGreaterThan(worse);
  });

  it("rejects breakdown disruptions where expected return precedes start", () => {
    expect(
      breakdownDisruptionSchema.safeParse({
        equipmentId: "00000000-0000-4000-8000-000000000001",
        unavailableFrom: "2026-07-10T18:00:00+05:30",
        expectedAvailableAt: "2026-07-10T12:00:00+05:30",
        reason: "Hydraulic hose leak",
      }).success,
    ).toBe(false);
    expect(
      breakdownDisruptionSchema.safeParse({
        equipmentId: "00000000-0000-4000-8000-000000000001",
        unavailableFrom: "2026-07-10T09:00:00+05:30",
        expectedAvailableAt: "2026-07-10T18:00:00+05:30",
        reason: "Hydraulic hose leak",
      }).success,
    ).toBe(true);
  });
});

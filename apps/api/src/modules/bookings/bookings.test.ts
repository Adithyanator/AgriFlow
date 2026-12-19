import { expect, it, describe } from "vitest";
import { can, Role } from "@agriflow/shared";
import {
  listSchema,
  createBookingSchema,
  queueOverrideSchema,
  cancelBookingSchema,
} from "./bookings.validation.js";
import { calculateQueueScore, normalizeWeights } from "./queue-engine.js";
import { assertBookingTransition } from "./bookings.service.js";

it("bookings restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "bookings"))
      .sort(),
  ).toEqual(["DISPATCHER", "FARMER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

it("queue restricts readers and rejects oversized pages", () => {
  expect(
    Object.values(Role)
      .filter((role) => can(role, "queue"))
      .sort(),
  ).toEqual(["DISPATCHER", "OWNER"]);
  expect(listSchema.safeParse({ limit: 101 }).success).toBe(false);
});

describe("AgriQueue deterministic priority engine", () => {
  const now = new Date("2026-07-10T06:00:00Z");

  it("calculates normalized 50/30/20 weighted priority scores accurately", () => {
    const score = calculateQueueScore({
      requestedAt: new Date("2026-07-06T12:00:00Z"), // 3.75 days -> 53.57/100
      requestedDate: new Date("2026-07-10T12:00:00Z"), // within 24h -> 95/100
      urgency: 4, // 80/100
      weatherReady: true,
      now,
    });
    expect(score.waitingScore).toBeCloseTo(53.57, 1);
    expect(score.urgencyScore).toBe(80);
    expect(score.timeWindowScore).toBe(95);
    expect(score.combinedScore).toBeCloseTo(
      score.waitingScore * 0.5 +
        score.urgencyScore * 0.3 +
        score.timeWindowScore * 0.2,
      1,
    );
    expect(score.finalPriority).toBe(Math.round(score.combinedScore));
    expect(score.explanation.length).toBeGreaterThanOrEqual(3);
  });

  it("preserves original waiting time and activates starvation protection", () => {
    const longWait = calculateQueueScore({
      requestedAt: new Date("2026-07-04T06:00:00Z"), // 6 days waited
      requestedDate: new Date("2026-07-12T06:00:00Z"),
      urgency: 2,
      weatherReady: true,
      isRescheduled: true,
      now,
    });
    expect(longWait.starvationProtected).toBe(true);
    expect(longWait.waitingScore).toBeGreaterThanOrEqual(85);
    expect(
      longWait.explanation.some((line) =>
        line.includes("Original request timestamp preserved"),
      ),
    ).toBe(true);
  });

  it("reduces time-window suitability when field is under weather hold", () => {
    const ready = calculateQueueScore({
      requestedAt: new Date("2026-07-08T06:00:00Z"),
      requestedDate: new Date("2026-07-10T10:00:00Z"),
      urgency: 3,
      weatherReady: true,
      now,
    });
    const held = calculateQueueScore({
      requestedAt: new Date("2026-07-08T06:00:00Z"),
      requestedDate: new Date("2026-07-10T10:00:00Z"),
      urgency: 3,
      weatherReady: false,
      now,
    });
    expect(held.timeWindowScore).toBeLessThan(ready.timeWindowScore);
    expect(held.combinedScore).toBeLessThan(ready.combinedScore);
  });

  it("applies audited dispatcher override cleanly", () => {
    const overridden = calculateQueueScore({
      requestedAt: new Date("2026-07-09T06:00:00Z"),
      requestedDate: new Date("2026-07-12T06:00:00Z"),
      urgency: 1,
      weatherReady: true,
      overridePriority: 96,
      overrideReason: "Critical pest control window",
      now,
    });
    expect(overridden.overridden).toBe(true);
    expect(overridden.finalPriority).toBe(96);
    expect(
      overridden.explanation.some((l) => l.includes("Dispatcher override")),
    ).toBe(true);
  });

  it("normalizes custom configurable weights to sum to 1", () => {
    const w = normalizeWeights({ waiting: 60, urgency: 25, timeWindow: 15 });
    expect(w.waiting + w.urgency + w.timeWindow).toBeCloseTo(1, 5);
  });
});

describe("booking validation and lifecycle transitions", () => {
  it("requires valid positive quantities and mandatory override/cancel reasons", () => {
    expect(
      createBookingSchema.safeParse({
        farmerId: "00000000-0000-4000-8000-000000000001",
        fieldId: "00000000-0000-4000-8000-000000000002",
        serviceId: "00000000-0000-4000-8000-000000000003",
        requestedDate: "2026-07-12T09:00:00+05:30",
        estimatedArea: "0",
        estimatedDuration: "2",
      }).success,
    ).toBe(false);
    expect(
      queueOverrideSchema.safeParse({ priority: 90, reason: "" }).success,
    ).toBe(false);
    expect(
      queueOverrideSchema.safeParse({ priority: 90, reason: "Urgent pest risk" })
        .success,
    ).toBe(true);
    expect(cancelBookingSchema.safeParse({ reason: "x" }).success).toBe(false);
  });

  it("enforces valid booking status transitions", () => {
    expect(() => assertBookingTransition("REQUESTED", "QUEUED")).not.toThrow();
    expect(() =>
      assertBookingTransition("SCHEDULED", "RESCHEDULE_REQUIRED"),
    ).not.toThrow();
    expect(() =>
      assertBookingTransition("RESCHEDULE_REQUIRED", "QUEUED"),
    ).not.toThrow();
    expect(() => assertBookingTransition("COMPLETED", "CANCELLED")).toThrow();
    expect(() => assertBookingTransition("REQUESTED", "COMPLETED")).toThrow();
  });
});

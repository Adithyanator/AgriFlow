import { it, expect, describe } from "vitest";
import { Prisma } from "@prisma/client";
import { serviceReadiness } from "./fleet.maintenance.js";
import { exclusionReasons } from "./fleet.availability.js";
import {
  availabilitySchema,
  createInput,
  fleetQuery,
} from "./fleet.validation.js";

const hours = (v: string) => new Prisma.Decimal(v);
describe("service thresholds", () => {
  it.each([
    ["380", "HEALTHY", "120", "0"],
    ["480", "DUE_SOON", "20", "0"],
    ["500", "DUE", "0", "0"],
    ["545.25", "OVERDUE", "0", "45.25"],
  ])("computes %s h", (meter, state, left, overdue) => {
    const actual = serviceReadiness({
      current: hours(meter),
      interval: hours("250"),
      last: hours("250"),
      openDue: null,
    });
    expect(actual).toMatchObject({
      state,
      dueHours: "500",
      remainingHours: left,
      overdueHours: overdue,
    });
    expect(actual.hoursSinceService).toEqual(
      hours(meter).minus("250").toFixed(),
    );
  });
  it("uses the open work order before a computed baseline", () => {
    expect(
      serviceReadiness({
        current: hours("545"),
        interval: hours("250"),
        last: hours("0"),
        openDue: hours("500"),
      }),
    ).toMatchObject({ dueHours: "500", overdueHours: "45" });
  });
  it("does not invent a baseline or a meter", () => {
    for (const current of [hours("20"), null])
      expect(
        serviceReadiness({
          current,
          interval: hours("100"),
          last: null,
          openDue: null,
        }),
      ).toMatchObject({
        state: current ? "UNCONFIGURED" : "NOT_APPLICABLE",
        remainingHours: null,
      });
  });
});
describe("eligibility", () => {
  const window = { start: new Date(200), end: new Date(300) };
  const adjacent = {
    scheduledStart: new Date(100),
    scheduledEnd: new Date(200),
  };
  it("separates a reservation from the requested window", () => {
    expect(exclusionReasons("RESERVED", [adjacent], window)).toEqual([]);
    expect(
      exclusionReasons(
        "AVAILABLE",
        [{ ...adjacent, scheduledEnd: new Date(201) }],
        window,
      ),
    ).toContain("ALLOCATION_CONFLICT");
    expect(exclusionReasons("IN_USE", [], window)).toContain(
      "MISSING_ALLOCATION",
    );
  });
  it.each(["MAINTENANCE", "BREAKDOWN", "RETIRED"] as const)(
    "blocks %s",
    (status) => expect(exclusionReasons(status, [], window)).toContain(status),
  );
  it("rejects invalid intervals and filter injection", () => {
    expect(
      availabilitySchema.safeParse({
        equipmentId: "f033e539-b339-4a28-bd9c-451c87ade78d",
        start: window.end.toISOString(),
        end: window.start.toISOString(),
      }).success,
    ).toBe(false);
    expect(fleetQuery.safeParse({ status: "UNKNOWN" }).success).toBe(false);
    expect(fleetQuery.safeParse({ actorId: "someone" }).success).toBe(false);
    expect(createInput.safeParse({ status: "AVAILABLE" }).success).toBe(false);
  });
});

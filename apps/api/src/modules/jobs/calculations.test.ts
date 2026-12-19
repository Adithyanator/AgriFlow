import { describe, expect, it } from "vitest";
import { usage, overlaps } from "./calculations.js";
import { fuelCost } from "../fuel/fuel.service.js";
import { farmerInput } from "../farmers/farmers.validation.js";
import { fieldInput } from "../fields/fields.validation.js";
import { groupInput } from "../groups/groups.validation.js";
import { hindiMessage } from "../requests/messages.js";
const id = "11111111-1111-4111-8111-111111111111";
describe("field operations domain validation", () => {
  it("calculates the 5-hour meter, 1-hour approved adjustment and 4000 INR example exactly", () =>
    expect(usage("1240", "1245", "1", "3", "1000", "HOUR")).toEqual({
      meteredHours: "5.0000",
      nonBillableHours: "1.0000",
      billableHours: "4.0000",
      estimatedCharge: "4000.00",
    }));
  it("uses actual acreage for acreage services", () =>
    expect(usage("1", "2", "0", "3", "900", "ACRE").estimatedCharge).toBe(
      "2700.00",
    ));
  it("rejects decreasing meters", () =>
    expect(() => usage("10", "9", "0", "1", "1", "HOUR")).toThrow("End meter"));
  it("rejects negative billable usage rather than silently clamping", () =>
    expect(() => usage("10", "11", "2", "1", "1", "HOUR")).toThrow("exceed"));
  it("rejects zero actual acres", () =>
    expect(() => usage("1", "2", "0", "0", "1", "ACRE")).toThrow("positive"));
  it("preserves decimal-safe fuel cost", () => {
    expect(fuelCost("12", "90")).toBe("1080.00");
    expect(fuelCost("0.1", "0.2")).toBe("0.02");
  });
  it("rejects nonpositive fuel and negative prices", () => {
    expect(() => fuelCost("0", "90")).toThrow();
    expect(() => fuelCost("1", "-1")).toThrow();
  });
  it("accepts boundary-touching downtime but rejects overlapping and open sessions", () => {
    const d = (n: number) => new Date(n);
    expect(overlaps(d(2), d(3), [{ startedAt: d(1), endedAt: d(2) }])).toBe(
      false,
    );
    expect(overlaps(d(1), d(3), [{ startedAt: d(2), endedAt: d(4) }])).toBe(
      true,
    );
    expect(overlaps(d(2), d(3), [{ startedAt: d(1), endedAt: null }])).toBe(
      true,
    );
  });
  it("normalizes Indian country prefixes for duplicate detection", () => {
    expect(
      farmerInput.parse({
        name: "Demo Farmer",
        phone: "+919876543210",
        villageId: id,
      }).phone,
    ).toBe("9876543210");
  });
  it("rejects malformed phones and unknown fields", () =>
    expect(
      farmerInput.safeParse({
        name: "x",
        phone: "hello",
        villageId: id,
        isAdmin: true,
      }).success,
    ).toBe(false));
  it("requires valid area and distinct group members", () => {
    expect(
      fieldInput.safeParse({
        farmerId: id,
        villageId: id,
        cropId: id,
        seasonId: id,
        name: "Demo",
        area: "0",
        unit: "BIGHA",
      }).success,
    ).toBe(false);
    expect(
      groupInput.safeParse({ name: "Group", memberIds: [id, id] }).success,
    ).toBe(false);
  });
  it("never generates scheduled confirmations for pending requests", () =>
    expect(() =>
      hindiMessage("confirmed", {
        farmer: "Demo",
        field: "North",
        village: "Demo",
        service: "Tractor",
        bookingStatus: "REQUESTED",
      }),
    ).toThrow("scheduled"));
  it("renders Hindi schedule messages with actual data", () =>
    expect(
      hindiMessage("confirmed", {
        farmer: "Demo",
        field: "North",
        village: "Demo",
        service: "Tractor",
        bookingStatus: "SCHEDULED",
        scheduledStart: new Date("2026-07-10T03:00:00Z"),
      }),
    ).toContain("Tractor"));
});

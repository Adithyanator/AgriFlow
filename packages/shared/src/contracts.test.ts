import { describe, it, expect } from "vitest";
import {
  allocationInput,
  unavailable,
  completedJob,
  bookingInput,
} from "./schemas/index.ts";
const a = "aa11f100-0000-4000-8000-000000000001",
  b = "aa11f100-0000-4000-8000-000000000002";
const start = "2026-07-01T06:00:00Z",
  end = "2026-07-01T07:00:00Z";
describe("handoffs", () => {
  it("requires distinct equipment and ordered times", () => {
    const valid = {
      bookingId: a,
      equipmentId: a,
      operatorId: b,
      scheduledStart: start,
      scheduledEnd: end,
    };
    expect(allocationInput.safeParse(valid).success).toBe(true);
    for (const patch of [{ attachmentId: a }, { scheduledEnd: start }])
      expect(allocationInput.safeParse({ ...valid, ...patch }).success).toBe(
        false,
      );
  });
  it("requires exactly one disruption source", () => {
    const valid = {
      equipmentId: a,
      breakdownId: b,
      unavailableFrom: start,
      reason: "Service",
    };
    expect(unavailable.safeParse(valid).success).toBe(true);
    expect(unavailable.safeParse({ ...valid, maintenanceId: b }).success).toBe(
      false,
    );
  });
  it("rejects invalid area and unverified jobs", () => {
    expect(
      bookingInput.safeParse({
        farmerId: a,
        fieldId: b,
        serviceId: a,
        requestedDate: start,
        estimatedArea: "0",
        estimatedDuration: "1",
      }).success,
    ).toBe(false);
    expect(
      completedJob.safeParse({ jobId: a, farmerConfirmation: false }).success,
    ).toBe(false);
  });
});

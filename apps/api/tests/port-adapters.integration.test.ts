import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
import { db } from "../src/lib/db.js";
import {
  bindApplicationPorts,
  resetApplicationPortsForTest,
} from "../src/lib/bootstrap.js";
import { convert } from "../src/modules/requests/intake.js";
import { reportBreakdown } from "../src/modules/jobs/breakdown.js";

const suite = describe.skipIf(process.env.RUN_DB_TESTS !== "true");

async function withSerializableRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (
        attempt < 3 &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      ) {
        await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
  throw new Error("Exhausted serializable retries");
}

suite("startup-bound intake and breakdown ports", () => {
  const ids: {
    farmer?: string;
    field?: string;
    enquiry?: string;
    bookingFromEnquiry?: string;
    equipment?: string;
    bookingForJob?: string;
    allocation?: string;
    job?: string;
    breakdown?: string;
  } = {};
  let dispatcher: Account;
  let operatorAccount: Account;
  let serviceId: string;
  const receivedAt = new Date("2026-07-05T04:30:00.000Z");

  beforeAll(async () => {
    const tag = randomUUID().slice(0, 8);
    dispatcher = await db.user.findFirstOrThrow({
      where: { role: "DISPATCHER", active: true },
      select: { id: true, name: true, email: true, role: true },
    });
    const op = await db.operator.findFirstOrThrow({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { user: { email: "asc" } },
    });
    operatorAccount = op.user;

    const village = await db.village.findFirstOrThrow();
    const crop = await db.crop.findFirstOrThrow();
    const season = await db.season.findFirstOrThrow();
    const service = await db.rentalService.findFirstOrThrow({
      where: { unit: "HOUR" },
    });
    serviceId = service.id;

    const farmer = await db.farmer.create({
      data: {
        name: `Port Test Farmer ${tag}`,
        phone: "6" + String(Date.now()).slice(-9),
        villageId: village.id,
        demo: true,
      },
    });
    ids.farmer = farmer.id;

    const field = await db.field.create({
      data: {
        farmerId: farmer.id,
        villageId: village.id,
        cropId: crop.id,
        seasonId: season.id,
        name: `Port Plot ${tag}`,
        area: "3.0000",
        unit: "ACRE",
      },
    });
    ids.field = field.id;

    const enquiry = await db.enquiry.create({
      data: {
        farmerId: farmer.id,
        contactName: farmer.name,
        phone: farmer.phone,
        source: "CALL",
        receivedAt,
        capturedById: dispatcher.id,
        status: "PENDING",
        notes: "Port test phone enquiry",
      },
    });
    ids.enquiry = enquiry.id;

    const eqType = await db.equipmentType.findFirstOrThrow({
      where: { name: "Tractor" },
    });
    const equipment = await db.equipment.create({
      data: {
        name: `Breakdown Port Tractor ${tag}`,
        registration: `TST-BRK-${tag.toUpperCase()}`,
        typeId: eqType.id,
        status: "IN_USE",
        engineHours: "100.0000",
        isAttachment: false,
      },
    });
    ids.equipment = equipment.id;

    const bookingForJob = await db.booking.create({
      data: {
        fieldId: field.id,
        serviceId,
        requestedDate: new Date("2026-07-19T03:00:00.000Z"),
        estimatedArea: "3.0000",
        estimatedDuration: "3.0000",
        status: "IN_PROGRESS",
        appliedRentalRate: "1000.00",
      },
    });
    ids.bookingForJob = bookingForJob.id;

    await db.queueEntry.create({
      data: {
        bookingId: bookingForJob.id,
        requestedAt: receivedAt,
        urgency: 4,
        weatherReady: true,
        priority: 70,
      },
    });

    const allocation = await db.resourceAllocation.create({
      data: {
        bookingId: bookingForJob.id,
        equipmentId: equipment.id,
        operatorId: op.id,
        scheduledStart: new Date("2026-07-19T03:00:00.000Z"),
        scheduledEnd: new Date("2026-07-19T06:00:00.000Z"),
        status: "ACTIVE",
      },
    });
    ids.allocation = allocation.id;

    const job = await db.job.create({
      data: {
        allocationId: allocation.id,
        status: "IN_PROGRESS",
        startMeter: "100.0000",
        startedAt: new Date("2026-07-19T03:00:00.000Z"),
      },
    });
    ids.job = job.id;
  });

  afterAll(async () => {
    resetApplicationPortsForTest();
    const bookingIds = [ids.bookingFromEnquiry, ids.bookingForJob].filter(
      (v): v is string => Boolean(v),
    );
    if (ids.job) {
      await db.jobDowntime.deleteMany({ where: { jobId: ids.job } });
      await db.jobStatusHistory.deleteMany({ where: { jobId: ids.job } });
      await db.breakdown.deleteMany({ where: { jobId: ids.job } });
      await db.job.deleteMany({ where: { id: ids.job } });
    }
    if (bookingIds.length) {
      await db.rescheduleEvent.deleteMany({
        where: { bookingId: { in: bookingIds } },
      });
      await db.queueEntry.deleteMany({
        where: { bookingId: { in: bookingIds } },
      });
      await db.bookingStatusHistory.deleteMany({
        where: { bookingId: { in: bookingIds } },
      });
      await db.resourceAllocation.deleteMany({
        where: { bookingId: { in: bookingIds } },
      });
      await db.booking.deleteMany({ where: { id: { in: bookingIds } } });
    }
    const entityIds = [
      ...bookingIds,
      ids.enquiry,
      ids.job,
      ids.equipment,
    ].filter((v): v is string => Boolean(v));
    if (entityIds.length) {
      await db.auditLog.deleteMany({ where: { entityId: { in: entityIds } } });
    }
    if (ids.enquiry) {
      await db.enquiry.deleteMany({ where: { id: ids.enquiry } });
    }
    if (ids.field) {
      await db.field.deleteMany({ where: { id: ids.field } });
    }
    if (ids.farmer) {
      await db.farmer.deleteMany({ where: { id: ids.farmer } });
    }
    if (ids.equipment) {
      await db.equipment.deleteMany({ where: { id: ids.equipment } });
    }
    await db.$disconnect();
  });

  it("converts an enquiry into a queued booking preserving source and request timestamp", async () => {
    bindApplicationPorts();
    const payload = {
      farmerId: ids.farmer!,
      fieldId: ids.field!,
      serviceId,
      requestedDate: "2026-07-20T09:00:00+05:30",
      estimatedArea: "3.0000",
      estimatedDuration: "2.0000",
    };

    const first = await withSerializableRetry(() =>
      convert(ids.enquiry!, payload, dispatcher),
    );
    ids.bookingFromEnquiry = first.bookingId;
    const retry = await withSerializableRetry(() =>
      convert(ids.enquiry!, payload, dispatcher),
    );
    expect(retry.bookingId).toBe(first.bookingId);

    const [booking, enquiry, queue] = await Promise.all([
      db.booking.findUniqueOrThrow({ where: { id: first.bookingId } }),
      db.enquiry.findUniqueOrThrow({ where: { id: ids.enquiry } }),
      db.queueEntry.findUniqueOrThrow({
        where: { bookingId: first.bookingId },
      }),
    ]);

    expect(booking.enquiryId).toBe(ids.enquiry);
    expect(booking.status).toBe("QUEUED");
    expect(enquiry.status).toBe("PROCESSED");
    expect(queue.requestedAt.getTime()).toBe(receivedAt.getTime());
  });

  it("reports a job breakdown, pauses work, releases slot and preserves queue priority", async () => {
    bindApplicationPorts();
    const reported = await withSerializableRetry(() =>
      reportBreakdown(ids.job!, operatorAccount, {
        reason: "Engine overheating in field",
        severity: "HIGH",
        location: "North Plot",
      }),
    );
    ids.breakdown = reported.breakdownId;

    const [breakdown, equipment, allocation, booking, job, queue, slots] =
      await Promise.all([
        db.breakdown.findUniqueOrThrow({
          where: { id: reported.breakdownId },
        }),
        db.equipment.findUniqueOrThrow({ where: { id: ids.equipment } }),
        db.resourceAllocation.findUniqueOrThrow({
          where: { id: ids.allocation },
        }),
        db.booking.findUniqueOrThrow({ where: { id: ids.bookingForJob } }),
        db.job.findUniqueOrThrow({ where: { id: ids.job } }),
        db.queueEntry.findUniqueOrThrow({
          where: { bookingId: ids.bookingForJob },
        }),
        db.$queryRaw<Array<{ allocation_id: string }>>`
          SELECT allocation_id FROM allocation_slot WHERE allocation_id = ${ids.allocation}::uuid
        `,
      ]);

    expect(breakdown.status).toBe("REPORTED");
    expect(equipment.status).toBe("BREAKDOWN");
    expect(allocation.status).toBe("RELEASED");
    expect(slots).toHaveLength(0);
    expect(booking.status).toBe("RESCHEDULE_REQUIRED");
    expect(job.status).toBe("PAUSED");
    expect(queue.requestedAt.getTime()).toBe(receivedAt.getTime());
  });
});

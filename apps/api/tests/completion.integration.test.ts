import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
import { db } from "../src/lib/db.js";
import {
  bindApplicationPorts,
  resetApplicationPortsForTest,
} from "../src/lib/bootstrap.js";
import { execute, ports } from "../src/modules/jobs/execution.js";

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

suite("startup-bound job completion transaction", () => {
  const ids: {
    booking?: string;
    allocation?: string;
    job?: string;
    equipment?: string;
    operator?: string;
    field?: string;
    farmer?: string;
    service?: string;
  } = {};
  let operatorAccount: Account;
  const startMeter = new Prisma.Decimal("50.0000");
  const endMeter = new Prisma.Decimal("53.0000");
  const startedAt = new Date("2026-07-18T03:00:00.000Z");
  const finishedAt = new Date("2026-07-18T06:00:00.000Z");

  beforeAll(async () => {
    const tag = randomUUID().slice(0, 8);
    const op = await db.operator.findFirstOrThrow({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { user: { email: "asc" } },
    });
    operatorAccount = op.user;
    ids.operator = op.id;

    const eqType = await db.equipmentType.findFirstOrThrow({
      where: { name: "Tractor" },
    });
    const equipment = await db.equipment.create({
      data: {
        name: `Completion Test Tractor ${tag}`,
        registration: `TST-CMP-${tag.toUpperCase()}`,
        typeId: eqType.id,
        status: "RESERVED",
        engineHours: "40.0000",
        isAttachment: false,
      },
    });
    ids.equipment = equipment.id;

    const village = await db.village.findFirstOrThrow();
    const crop = await db.crop.findFirstOrThrow();
    const season = await db.season.findFirstOrThrow();
    const farmer = await db.farmer.create({
      data: {
        name: `Completion Test Farmer ${tag}`,
        phone: "7" + String(Date.now()).slice(-9),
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
        name: `Test Plot ${tag}`,
        area: "2.5000",
        unit: "ACRE",
      },
    });
    ids.field = field.id;

    const service = await db.rentalService.findFirstOrThrow({
      where: { unit: "HOUR" },
    });
    ids.service = service.id;

    const booking = await db.booking.create({
      data: {
        fieldId: field.id,
        serviceId: service.id,
        requestedDate: startedAt,
        estimatedArea: "2.5000",
        estimatedDuration: "3.0000",
        status: "SCHEDULED",
        appliedRentalRate: "1000.00",
      },
    });
    ids.booking = booking.id;

    const allocation = await db.resourceAllocation.create({
      data: {
        bookingId: booking.id,
        equipmentId: equipment.id,
        operatorId: op.id,
        scheduledStart: startedAt,
        scheduledEnd: finishedAt,
        status: "ACTIVE",
      },
    });
    ids.allocation = allocation.id;

    const job = await db.job.create({
      data: {
        allocationId: allocation.id,
        status: "AWAITING_CONFIRMATION",
        startMeter,
        endMeter,
        actualArea: "2.5000",
        startedAt,
        finishedAt,
      },
    });
    ids.job = job.id;

    await db.farmerConfirmation.create({
      data: {
        jobId: job.id,
        farmerId: farmer.id,
        confirmedAt: finishedAt,
        method: "ON_SCREEN_ACKNOWLEDGEMENT",
        status: "CONFIRMED",
        acknowledgement: "Test farmer verified work completed",
      },
    });
  });

  afterAll(async () => {
    resetApplicationPortsForTest();
    if (ids.job) {
      await db.invoiceLine.deleteMany({ where: { jobId: ids.job } });
      await db.invoice.deleteMany({ where: { issueKey: `job-${ids.job}` } });
      await db.operatorTimesheet.deleteMany({ where: { jobId: ids.job } });
      await db.farmerConfirmation.deleteMany({ where: { jobId: ids.job } });
      await db.jobStatusHistory.deleteMany({ where: { jobId: ids.job } });
      await db.job.deleteMany({ where: { id: ids.job } });
    }
    if (ids.booking) {
      await db.auditLog.deleteMany({
        where: {
          entityId: { in: [ids.booking, ...(ids.job ? [ids.job] : [])] },
        },
      });
      await db.bookingStatusHistory.deleteMany({
        where: { bookingId: ids.booking },
      });
      await db.resourceAllocation.deleteMany({
        where: { bookingId: ids.booking },
      });
      await db.booking.deleteMany({ where: { id: ids.booking } });
    }
    if (ids.field) {
      await db.field.deleteMany({ where: { id: ids.field } });
    }
    if (ids.farmer) {
      await db.farmer.deleteMany({ where: { id: ids.farmer } });
    }
    if (ids.equipment) {
      await db.maintenanceRecord.deleteMany({
        where: { equipmentId: ids.equipment },
      });
      await db.equipment.deleteMany({ where: { id: ids.equipment } });
    }
    await db.$disconnect();
  });

  it("rolls back completeBooking and job status if verifiedUsage throws", async () => {
    bindApplicationPorts();
    expect(ports.completeBooking).toBeDefined();
    expect(ports.verifiedUsage).toBeDefined();

    const realVerified = ports.verifiedUsage!;
    ports.verifiedUsage = {
      async record() {
        throw new Error("Simulated downstream verifiedUsage failure");
      },
    };

    try {
      await expect(
        withSerializableRetry(() =>
          execute(ids.job!, operatorAccount, "complete", {}),
        ),
      ).rejects.toThrow("Simulated downstream verifiedUsage failure");
    } finally {
      ports.verifiedUsage = realVerified;
    }

    const job = await db.job.findUniqueOrThrow({ where: { id: ids.job } });
    const booking = await db.booking.findUniqueOrThrow({
      where: { id: ids.booking },
    });
    const allocation = await db.resourceAllocation.findUniqueOrThrow({
      where: { id: ids.allocation },
    });
    const equipment = await db.equipment.findUniqueOrThrow({
      where: { id: ids.equipment },
    });

    expect(job.status).toBe("AWAITING_CONFIRMATION");
    expect(booking.status).toBe("SCHEDULED");
    expect(allocation.status).toBe("ACTIVE");
    expect(equipment.status).toBe("RESERVED");
    expect(
      await db.invoiceLine.count({ where: { jobId: ids.job } }),
    ).toBe(0);
    expect(
      await db.operatorTimesheet.count({ where: { jobId: ids.job } }),
    ).toBe(0);
  });

  it("completes job, booking, release, meter, invoice & timesheet atomically and idempotently", async () => {
    bindApplicationPorts();

    await withSerializableRetry(() =>
      execute(ids.job!, operatorAccount, "complete", {}),
    );
    // Retry must be completely idempotent
    await withSerializableRetry(() =>
      execute(ids.job!, operatorAccount, "complete", {}),
    );

    const [job, booking, allocation, equipment, invoiceLine, timesheet, slots] =
      await Promise.all([
        db.job.findUniqueOrThrow({ where: { id: ids.job } }),
        db.booking.findUniqueOrThrow({ where: { id: ids.booking } }),
        db.resourceAllocation.findUniqueOrThrow({
          where: { id: ids.allocation },
        }),
        db.equipment.findUniqueOrThrow({ where: { id: ids.equipment } }),
        db.invoiceLine.findUniqueOrThrow({ where: { jobId: ids.job } }),
        db.operatorTimesheet.findUniqueOrThrow({ where: { jobId: ids.job } }),
        db.$queryRaw<Array<{ allocation_id: string }>>`
          SELECT allocation_id FROM allocation_slot WHERE allocation_id = ${ids.allocation}::uuid
        `,
      ]);

    expect(job.status).toBe("COMPLETED");
    expect(booking.status).toBe("COMPLETED");
    expect(allocation.status).toBe("RELEASED");
    expect(slots).toHaveLength(0);
    expect(equipment.status).toBe("AVAILABLE");
    expect(equipment.engineHours.equals(endMeter)).toBe(true);
    expect(invoiceLine.quantity.toFixed(4)).toBe("3.0000");
    expect(invoiceLine.unitPrice.toFixed(2)).toBe("1000.00");
    expect(timesheet.hours.toFixed(4)).toBe("3.0000");
    expect(
      await db.bookingStatusHistory.count({
        where: { bookingId: ids.booking, status: "COMPLETED" },
      }),
    ).toBe(1);
    expect(
      await db.invoice.count({ where: { issueKey: `job-${ids.job}` } }),
    ).toBe(1);
    expect(
      await db.operatorTimesheet.count({ where: { jobId: ids.job } }),
    ).toBe(1);

    // Confirm binding is idempotent when called repeatedly
    bindApplicationPorts();
    expect(ports.completeBooking).toBeDefined();
    expect(ports.verifiedUsage).toBeDefined();
  });
});

import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import request from "supertest";
import { Prisma } from "@prisma/client";
import type { Account, BookingInput, CompletedJob } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { app } from "../../app.js";
import { env } from "../../config/env.js";
import { saveFarmer } from "../farmers/farmers.service.js";
import { farmerInput } from "../farmers/farmers.validation.js";
import { saveField, convertLand } from "../fields/fields.service.js";
import { capture } from "../requests/requests.service.js";
import { convert, intakePorts } from "../requests/intake.js";
import { saveGroup, addRate } from "../groups/groups.service.js";
import {
  execute,
  proof,
  ports,
  adjustment,
  jobAssignment,
} from "./execution.js";
import { reportBreakdown, breakdownPorts } from "./breakdown.js";
import { savePhoto } from "./jobs.service.js";
import { recordFuel } from "../fuel/fuel.service.js";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2USsAAAAASUVORK5CYII=",
  "base64",
);
const fixtureIds: Record<string, string> = {};
let owner: Account, operator: Account, foreign: Account;
const photoKeys: string[] = [];
const demoPhone = "8" + String(Date.now()).slice(-9);
const suite = describe.skipIf(process.env.RUN_DB_TESTS !== "true");
suite("Member 2 database workflows", () => {
  beforeAll(async () => {
    owner = await db.user.findFirstOrThrow({
      where: { role: "OWNER" },
      select: { id: true, name: true, email: true, role: true },
    });
    const operators = await db.user.findMany({
      where: { role: "OPERATOR" },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { email: "asc" },
    });
    [operator, foreign] = operators;
    const district = await db.district.create({
      data: { name: "Fictional Member 2 " + randomUUID() },
    });
    fixtureIds.district = district.id;
    const village = await db.village.create({
      data: { name: "Fictional demo village", districtId: district.id },
    });
    fixtureIds.village = village.id;
    fixtureIds.crop = (await db.crop.findFirstOrThrow()).id;
    fixtureIds.season = (await db.season.findFirstOrThrow()).id;
    await db.landConversionRule.create({
      data: {
        districtId: district.id,
        unit: "BIGHA",
        acresPerUnit: "0.25",
        validFrom: new Date("2020-01-01"),
        illustrative: true,
      },
    });
  });
  afterAll(async () => {
    intakePorts.booking = undefined;
    intakePorts.linkSource = undefined;
    ports.completeBooking = undefined;
    ports.verifiedUsage = undefined;
    breakdownPorts.reporting = undefined;
    // Test records are confined to the explicitly selected disposable database.
    for (const key of photoKeys)
      await unlink(join(env.UPLOAD_DIR, key)).catch(() => undefined);
    if (fixtureIds.job) {
      await db.enquiry.updateMany({
        where: { sourceJobId: fixtureIds.job },
        data: { sourceJobId: null },
      });
      await db.fuelLog.deleteMany({ where: { jobId: fixtureIds.job } });
      await db.farmerConfirmation.deleteMany({
        where: { jobId: fixtureIds.job },
      });
      await db.jobPhoto.deleteMany({ where: { jobId: fixtureIds.job } });
      await db.jobDowntime.deleteMany({ where: { jobId: fixtureIds.job } });
      await db.jobStatusHistory.deleteMany({
        where: { jobId: fixtureIds.job },
      });
      await db.job.deleteMany({ where: { id: fixtureIds.job } });
    }
    if (fixtureIds.booking) {
      await db.resourceAllocation.deleteMany({
        where: { bookingId: fixtureIds.booking },
      });
      await db.queueEntry.deleteMany({
        where: { bookingId: fixtureIds.booking },
      });
      await db.bookingStatusHistory.deleteMany({
        where: { bookingId: fixtureIds.booking },
      });
      await db.booking.deleteMany({ where: { id: fixtureIds.booking } });
    }
    if (fixtureIds.farmer) {
      await db.farmerGroup.updateMany({
        where: { representativeId: fixtureIds.farmer },
        data: { representativeId: null },
      });
      await db.enquiry.deleteMany({ where: { farmerId: fixtureIds.farmer } });
      await db.farmerGroupMember.deleteMany({
        where: { farmerId: fixtureIds.farmer },
      });
      await db.field.deleteMany({ where: { farmerId: fixtureIds.farmer } });
      await db.farmer.deleteMany({ where: { id: fixtureIds.farmer } });
    }
    if (fixtureIds.group) {
      await db.groupRate.deleteMany({ where: { groupId: fixtureIds.group } });
      await db.farmerGroup.deleteMany({ where: { id: fixtureIds.group } });
    }
    if (fixtureIds.equipment)
      await db.equipment.deleteMany({ where: { id: fixtureIds.equipment } });
    if (fixtureIds.harvest)
      await db.rentalService.deleteMany({ where: { id: fixtureIds.harvest } });
    if (fixtureIds.district) {
      await db.landConversionRule.deleteMany({
        where: { districtId: fixtureIds.district },
      });
      await db.village.deleteMany({
        where: { districtId: fixtureIds.district },
      });
      await db.district.deleteMany({ where: { id: fixtureIds.district } });
    }
    await db.auditLog.deleteMany({
      where: { entityId: { in: Object.values(fixtureIds) } },
    });
    await db.$disconnect();
  });
  it("registers a farmer and rejects normalized duplicate phone registration", async () => {
    const farmer = await saveFarmer(
      farmerInput.parse({
        name: "Fictional Member 2 Farmer",
        phone: demoPhone,
        villageId: fixtureIds.village,
      }),
      owner.id,
    );
    fixtureIds.farmer = farmer.id;
    await expect(
      saveFarmer(
        farmerInput.parse({
          name: "Duplicate",
          phone: "+91" + demoPhone,
          villageId: fixtureIds.village,
        }),
        owner.id,
      ),
    ).rejects.toThrow("already exists");
  });
  it("stores multiple fields and canonical district-specific acreage", async () => {
    const input = {
      farmerId: fixtureIds.farmer,
      villageId: fixtureIds.village,
      cropId: fixtureIds.crop,
      seasonId: fixtureIds.season,
      name: "Fictional 12 bigha",
      area: "12",
      unit: "BIGHA" as const,
    };
    const field = await saveField(input, owner.id);
    fixtureIds.field = field.id;
    await saveField(
      { ...input, name: "Second field", area: "2", unit: "ACRE" },
      owner.id,
    );
    expect(field.areaInAcres?.toString()).toBe("3");
    expect(field.acresPerUnit?.toString()).toBe("0.25");
    expect(
      await db.field.count({ where: { farmerId: fixtureIds.farmer } }),
    ).toBe(2);
    await expect(convertLand({ ...input, unit: "HECTARE" })).rejects.toThrow(
      "No valid conversion",
    );
  });
  it("captures missed calls and leaves requests pending when booking intake is unavailable", async () => {
    const enquiry = await capture(
      {
        contactName: "Fictional Farmer",
        phone: demoPhone,
        source: "MISSED_CALL",
        farmerId: fixtureIds.farmer,
        callbackRequired: true,
      },
      owner.id,
    );
    fixtureIds.enquiry = enquiry.id;
    fixtureIds.service = (
      await db.rentalService.findFirstOrThrow({
        where: { name: "Tractor + Rotavator" },
      })
    ).id;
    const input = {
      farmerId: fixtureIds.farmer,
      fieldId: fixtureIds.field,
      serviceId: fixtureIds.service,
      requestedDate: new Date().toISOString(),
      estimatedArea: "3",
      estimatedDuration: "5",
    };
    await expect(convert(enquiry.id, input, owner)).rejects.toThrow(
      "not connected",
    );
    expect(
      (await db.enquiry.findUniqueOrThrow({ where: { id: enquiry.id } }))
        .status,
    ).toBe("PENDING");
  });
  it("converts once through the real transaction boundary and preserves original request time", async () => {
    const create = vi.fn(
      async (input: BookingInput, tx: Prisma.TransactionClient) => {
        const booking = await tx.booking.create({
          data: {
            fieldId: input.fieldId,
            serviceId: input.serviceId,
            enquiryId: input.enquiryId,
            requestedDate: new Date(input.requestedDate),
            estimatedArea: input.estimatedArea,
            estimatedDuration: input.estimatedDuration,
            appliedRentalRate: "1000",
            queueEntry_booking: {
              create: {
                requestedAt: new Date(input.originalRequestTimestamp!),
              },
            },
          },
        });
        return { bookingId: booking.id };
      },
    );
    intakePorts.booking = { create };
    const input = {
      farmerId: fixtureIds.farmer,
      fieldId: fixtureIds.field,
      serviceId: fixtureIds.service,
      requestedDate: new Date().toISOString(),
      estimatedArea: "3",
      estimatedDuration: "5",
    };
    const a = await convert(fixtureIds.enquiry, input, owner),
      b = await convert(fixtureIds.enquiry, input, owner);
    expect(a).toEqual(b);
    expect(create).toHaveBeenCalledTimes(1);
    fixtureIds.booking = a.bookingId;
    await expect(
      convert(fixtureIds.enquiry, { ...input, estimatedArea: "4" }, owner),
    ).rejects.toThrow("different booking");
    const source = await db.enquiry.findUniqueOrThrow({
      where: { id: fixtureIds.enquiry },
    });
    const queue = await db.queueEntry.findUniqueOrThrow({
      where: { bookingId: a.bookingId },
    });
    expect(queue.requestedAt).toEqual(source.receivedAt);
  });
  it("manages group membership and append-only negotiated rates", async () => {
    const group = await saveGroup(
      {
        name: "Fictional test group " + randomUUID(),
        memberIds: [fixtureIds.farmer],
        representativeId: fixtureIds.farmer,
      },
      owner.id,
    );
    fixtureIds.group = group.id;
    const rate = await addRate(
      group.id,
      {
        serviceId: fixtureIds.service,
        rate: "850",
        validFrom: new Date().toISOString(),
      },
      owner.id,
    );
    expect(rate.unit).toBe("HOUR");
    await expect(
      saveGroup(
        {
          name: group.name,
          memberIds: [],
          representativeId: fixtureIds.farmer,
        },
        owner.id,
        group.id,
      ),
    ).rejects.toThrow("Representative");
  });
  it("creates a single assigned job through the scheduling handoff", async () => {
    fixtureIds.equipment = (
      await db.equipment.create({
        data: {
          name: "Fictional test tractor",
          registration: "TEST-" + randomUUID(),
          typeId: (await db.equipmentType.findFirstOrThrow()).id,
          engineHours: "1240",
        },
      })
    ).id;
    const operatorRecord = await db.operator.findUniqueOrThrow({
      where: { userId: operator.id },
    });
    fixtureIds.operator = operatorRecord.id;
    const start = new Date("2038-01-01T00:00:00Z"),
      end = new Date("2038-01-01T08:00:00Z");
    await db.booking.update({
      where: { id: fixtureIds.booking },
      data: { status: "SCHEDULED" },
    });
    await db.resourceAllocation.create({
      data: {
        bookingId: fixtureIds.booking,
        equipmentId: fixtureIds.equipment,
        operatorId: operatorRecord.id,
        scheduledStart: start,
        scheduledEnd: end,
      },
    });
    const input = {
      bookingId: fixtureIds.booking,
      equipmentId: fixtureIds.equipment,
      operatorId: operatorRecord.id,
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
    };
    const a = await db.$transaction((tx) => jobAssignment.assign(input, tx)),
      b = await db.$transaction((tx) => jobAssignment.assign(input, tx));
    expect(a).toEqual(b);
    fixtureIds.job = a.jobId;
  });
  it("rejects foreign operators and invalid transitions, and starts idempotently", async () => {
    await expect(
      execute(fixtureIds.job, foreign, "start", { startMeter: "1240" }),
    ).rejects.toThrow("not found");
    await expect(
      execute(fixtureIds.job, operator, "resume", {}),
    ).rejects.toThrow("paused");
    await expect(
      execute(fixtureIds.job, operator, "start", { startMeter: "1239" }),
    ).rejects.toThrow("known machine");
    await execute(fixtureIds.job, operator, "start", { startMeter: "1240" });
    await execute(fixtureIds.job, operator, "start", { startMeter: "1240" });
    expect(
      await db.jobStatusHistory.count({
        where: { jobId: fixtureIds.job, status: "IN_PROGRESS" },
      }),
    ).toBe(1);
    await db.job.update({
      where: { id: fixtureIds.job },
      data: { startedAt: new Date(Date.now() - 6 * 3600000) },
    });
  });
  it("records non-overlapping engine downtime and requires owner approval", async () => {
    const start = new Date(Date.now() - 5 * 3600000).toISOString(),
      end = new Date(Date.now() - 4 * 3600000).toISOString();
    await execute(fixtureIds.job, operator, "downtime", {
      startedAt: start,
      endedAt: end,
      reason: "Soil recovery",
      engineRunning: true,
    });
    await expect(
      execute(fixtureIds.job, operator, "downtime", {
        startedAt: start,
        endedAt: end,
        reason: "Duplicate interval",
        engineRunning: true,
      }),
    ).rejects.toThrow("overlap");
    const stop = await db.jobDowntime.findFirstOrThrow({
      where: { jobId: fixtureIds.job },
    });
    await expect(
      execute(fixtureIds.job, operator, "approve-downtime", {
        downtimeId: stop.id,
        engineHours: "1",
        reason: "Agreed with farmer",
      }),
    ).rejects.toThrow("owner");
    await execute(fixtureIds.job, owner, "approve-downtime", {
      downtimeId: stop.id,
      engineHours: "1",
      reason: "Approved soil recovery",
    });
    expect((await adjustment(db, fixtureIds.job)).toString()).toBe("1");
  });
  it("pauses and resumes without deducting engine-off downtime", async () => {
    await execute(fixtureIds.job, operator, "pause", {
      reason: "RAIN",
      notes: "Engine stopped",
      engineRunning: false,
    });
    await expect(
      execute(fixtureIds.job, operator, "pause", {
        reason: "RAIN",
        notes: "Again",
        engineRunning: false,
      }),
    ).rejects.toThrow("active");
    await execute(fixtureIds.job, operator, "resume", {});
    const stop = await db.jobDowntime.findFirstOrThrow({
      where: { jobId: fixtureIds.job, engineRunning: false },
    });
    await expect(
      execute(fixtureIds.job, owner, "approve-downtime", {
        downtimeId: stop.id,
        engineHours: "0.1",
        reason: "Incorrect subtraction",
      }),
    ).rejects.toThrow("Engine-off");
    expect((await adjustment(db, fixtureIds.job)).toString()).toBe("1");
  });
  it("logs exact fuel costs once and rejects mismatched retries and foreign jobs", async () => {
    const input = {
      idempotencyKey: randomUUID(),
      jobId: fixtureIds.job,
      equipmentId: fixtureIds.equipment,
      liters: "12",
      pricePerLiter: "90",
      filledAt: new Date().toISOString(),
    };
    const a = await recordFuel(input, operator),
      b = await recordFuel(input, operator);
    expect(a.id).toBe(b.id);
    expect(a.cost.toString()).toBe("1080");
    await expect(
      recordFuel({ ...input, liters: "13" }, operator),
    ).rejects.toThrow("different fuel");
    await expect(recordFuel(input, foreign)).rejects.toThrow("not found");
  });
  it("requires a photo, correct meters and positive acreage before work review", async () => {
    await expect(
      execute(fixtureIds.job, operator, "finish", {
        endMeter: "1245",
        actualArea: "3",
      }),
    ).rejects.toThrow("photo");
    const file = { buffer: png, mimetype: "image/png" } as Express.Multer.File;
    await expect(savePhoto(fixtureIds.job, foreign, file)).rejects.toThrow(
      "not found",
    );
    const photo = await savePhoto(fixtureIds.job, operator, file);
    const saved = await db.jobPhoto.findUniqueOrThrow({
      where: { id: photo.id },
    });
    photoKeys.push(saved.storageKey);
    fixtureIds.photo = photo.id;
    await expect(
      execute(fixtureIds.job, operator, "finish", {
        endMeter: "1239",
        actualArea: "3",
      }),
    ).rejects.toThrow("below");
    await expect(
      execute(fixtureIds.job, operator, "finish", {
        endMeter: "1245",
        actualArea: "0",
      }),
    ).rejects.toThrow();
    await execute(fixtureIds.job, operator, "finish", {
      endMeter: "1245",
      actualArea: "3",
    });
    expect(
      (await proof(fixtureIds.job, operator)).totals?.estimatedCharge,
    ).toBe("4000.00");
  });
  it("serves private photos only to authorized owners and assigned operators", async () => {
    const client = request.agent(app);
    await client
      .post("/api/v1/auth/login")
      .send({ email: foreign.email, password: process.env.DEMO_PASSWORD })
      .expect(200);
    await client
      .get("/api/v1/jobs/" + fixtureIds.job + "/photos/" + fixtureIds.photo)
      .expect(404);
    await request(app)
      .get("/api/v1/jobs/" + fixtureIds.job + "/photos/" + fixtureIds.photo)
      .expect(401);
  });
  it("requires new farmer acknowledgement after audited dispute resolution", async () => {
    await execute(fixtureIds.job, operator, "dispute", {
      reason: "Farmer disagrees with area",
    });
    await expect(
      execute(fixtureIds.job, operator, "complete", {}),
    ).rejects.toThrow("disputed");
    await expect(
      execute(fixtureIds.job, operator, "confirm", {
        farmerId: fixtureIds.farmer,
        acknowledgement: "Farmer agrees",
      }),
    ).rejects.toThrow("resolve");
    await execute(fixtureIds.job, owner, "resolve", {
      reason: "Reviewed field together and agreed acreage",
    });
    await expect(
      execute(fixtureIds.job, operator, "complete", {}),
    ).rejects.toThrow("acknowledgement");
    await execute(fixtureIds.job, operator, "confirm", {
      farmerId: fixtureIds.farmer,
      acknowledgement:
        "Fictional farmer reviewed and agreed to the recorded work",
    });
    await expect(
      execute(fixtureIds.job, operator, "complete", {}),
    ).rejects.toThrow("waiting");
  });
  it("rolls back failed handoffs and completes exactly once with verified finance data and follow-up", async () => {
    const reaper = await db.rentalService.findFirstOrThrow({
      where: { name: "Straw Reaper" },
    });
    // A separate configured service avoids altering shared seed service behaviour.
    const harvest = await db.rentalService.create({
      data: {
        name: "Fictional harvesting " + randomUUID(),
        unit: "HOUR",
        followUpServiceId: reaper.id,
      },
    });
    fixtureIds.harvest = harvest.id;
    await db.booking.update({
      where: { id: fixtureIds.booking },
      data: { serviceId: harvest.id },
    });
    ports.completeBooking = async (bookingId, actor, tx) => {
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: "COMPLETED" },
      });
      await tx.bookingStatusHistory.create({
        data: { bookingId, status: "COMPLETED", actorId: actor.id },
      });
    };
    ports.verifiedUsage = {
      record: async () => {
        throw new Error("Simulated finance failure");
      },
    };
    await expect(
      execute(fixtureIds.job, operator, "complete", {}),
    ).rejects.toThrow("finance failure");
    expect(
      (await db.job.findUniqueOrThrow({ where: { id: fixtureIds.job } }))
        .status,
    ).toBe("AWAITING_CONFIRMATION");
    expect(
      (
        await db.booking.findUniqueOrThrow({
          where: { id: fixtureIds.booking },
        })
      ).status,
    ).toBe("SCHEDULED");
    const record = vi.fn(
      async (_input: CompletedJob, _tx: Prisma.TransactionClient) => {},
    );
    ports.verifiedUsage = { record };
    await execute(fixtureIds.job, operator, "complete", {});
    await execute(fixtureIds.job, operator, "complete", {});
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0]?.[0]).toMatchObject({
      billableHours: "4.0000",
      nonBillableHours: "1.0000",
      fuelCost: "1080.00",
      farmerConfirmation: true,
    });
    expect(
      await db.enquiry.count({ where: { sourceJobId: fixtureIds.job } }),
    ).toBe(1);
    expect(
      (await db.job.findUniqueOrThrow({ where: { id: fixtureIds.job } }))
        .verifiedUsage,
    ).toMatchObject({ actualArea: "3" });
  });
  it("fails breakdown reporting explicitly when maintenance is unavailable", async () => {
    // The completed job rejects before any maintenance write.
    await expect(
      reportBreakdown(fixtureIds.job, operator, {
        reason: "Fictional hydraulic leak",
        severity: "HIGH",
        location: "Demo field",
      }),
    ).rejects.toThrow("active");
  });
});

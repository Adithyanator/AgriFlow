import { Prisma } from "@prisma/client";
import { HttpError } from "../../utils/http.js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { completedJob, type CompletedJob } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { app } from "../../app.js";
import { ports } from "../jobs/execution.js";
import { saveProfile } from "../fleet/fleet.profile.js";
import { recordVerifiedBatch, verifiedUsage } from "./verified-usage.js";

const base = "/api/v1/invoices";
const owner = request.agent(app);
const farmer = request.agent(app);
const other = request.agent(app);
const operator = request.agent(app);
const jobIds: string[] = [],
  bookingIds: string[] = [],
  equipmentIds: string[] = [],
  paymentIds: string[] = [];
let ownerId: string;
async function login(agent: ReturnType<typeof request.agent>, alias: string) {
  await agent
    .post("/api/v1/auth/login")
    .send({ email: alias + "@demo.test", password: process.env.DEMO_PASSWORD })
    .expect(200);
}
async function fixture(
  unit: "HOUR" | "ACRE" = "HOUR",
  equipmentId?: string,
): Promise<CompletedJob> {
  const field = await db.field.findFirstOrThrow({
    where: { farmer: { user: { email: "farmer1@demo.test" } } },
  });
  const service = await db.rentalService.findFirstOrThrow({
    where: { unit, followUpServiceId: null },
  });
  const worker = await db.operator.findFirstOrThrow({
    where: { user: { email: "operator1@demo.test" } },
  });
  const type = await db.equipmentType.findFirstOrThrow({
    where: { name: "Tractor" },
  });
  if (!equipmentId) {
    const machine = await db.equipment.create({
      data: {
        name: "Finance test machine",
        registration: "TEST-" + randomUUID(),
        typeId: type.id,
        engineHours: "100",
        status: "IN_USE",
      },
    });
    equipmentIds.push(machine.id);
    equipmentId = machine.id;
  }
  const startedAt = new Date(Date.UTC(2025, 1, 1 + jobIds.length, 1));
  const at = (hours: number) => new Date(startedAt.getTime() + hours * 3600000);
  const booking = await db.booking.create({
    data: {
      fieldId: field.id,
      serviceId: service.id,
      status: "SCHEDULED",
      requestedDate: startedAt,
      estimatedArea: "2",
      estimatedDuration: "5",
      appliedRentalRate: "850.25",
    },
  });
  bookingIds.push(booking.id);
  const allocation = await db.resourceAllocation.create({
    data: {
      bookingId: booking.id,
      equipmentId,
      operatorId: worker.id,
      scheduledStart: startedAt,
      scheduledEnd: at(6),
    },
  });
  const job = await db.job.create({
    data: {
      status: "AWAITING_CONFIRMATION",
      allocationId: allocation.id,
      startedAt,
      finishedAt: at(6),
      startMeter: "100",
      endMeter: "105",
      actualArea: "2.125",
      jobStatusHistory_job: {
        create: { status: "AWAITING_CONFIRMATION", actorId: worker.userId },
      },
      farmerConfirmation_job: {
        create: {
          farmerId: field.farmerId,
          method: "ON_SCREEN_ACKNOWLEDGEMENT",
          status: "CONFIRMED",
          confirmedAt: at(7),
          acknowledgement: "Fictional farmer accepted test measurements",
        },
      },
      jobDowntime_job: {
        create: [
          {
            startedAt: at(1),
            endedAt: at(2),
            reason: "Unproductive engine time",
            engineRunning: true,
            billable: false,
            approvedById: ownerId,
            approvedAt: at(3),
            approvedEngineHours: "0.75",
          },
          {
            startedAt: at(3),
            endedAt: at(4),
            reason: "Lunch break",
            engineRunning: false,
            billable: true,
          },
        ],
      },
    },
  });
  jobIds.push(job.id);
  return {
    jobId: job.id,
    bookingId: booking.id,
    equipmentId,
    operatorId: worker.id,
    farmerId: field.farmerId,
    serviceId: service.id,
    fieldId: field.id,
    farmerConfirmation: true,
    startMeter: "100",
    endMeter: "105",
    actualArea: "2.125",
    appliedRentalRate: "850.25",
    fuelCost: "0.00",
    actualStart: startedAt.toISOString(),
    actualEnd: at(6).toISOString(),
    meteredHours: "5",
    nonBillableHours: "0.75",
    billableHours: "4.25",
    operatorWorkingHours: "4",
  };
}
const processOne = (input: CompletedJob) =>
  db.$transaction((tx) => verifiedUsage.record(input, tx));
const batch = (inputs: CompletedJob[]) =>
  db.$transaction((tx) => recordVerifiedBatch(inputs, tx));
const meter = async (id: string) =>
  (
    await db.equipment.findUniqueOrThrow({ where: { id } })
  ).engineHours.toFixed();
const lineFor = (jobId: string) =>
  db.invoiceLine.findUniqueOrThrow({
    where: { jobId },
    include: { invoice: true },
  });
async function checkClean(input: CompletedJob) {
  const jobId = input.jobId;
  expect(await db.invoiceLine.count({ where: { jobId } })).toBe(0);
  expect(await db.invoice.count({ where: { issueKey: "job-" + jobId } })).toBe(
    0,
  );
  expect(await db.operatorTimesheet.count({ where: { jobId } })).toBe(0);
  expect(
    await db.auditLog.count({
      where: { entityId: jobId, action: "finance.usage_recorded" },
    }),
  ).toBe(0);
  expect(await meter(input.equipmentId)).toBe("100");
}
describe.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "Verified field usage and invoices",
  () => {
    beforeAll(async () => {
      ownerId = (await db.user.findFirstOrThrow({ where: { role: "OWNER" } }))
        .id;
      await login(owner, "owner");
      await login(farmer, "farmer1");
      await login(other, "farmer2");
      await login(operator, "operator1");
    }, 30000);
    afterAll(async () => {
      ports.completeBooking = undefined;
      ports.verifiedUsage = undefined;
      const jobId = { in: jobIds };
      const invoiceIds = (
        await db.invoiceLine.findMany({
          where: { jobId },
          select: { invoiceId: true },
        })
      ).map((l) => l.invoiceId);
      await db.$transaction([
        db.paymentAllocation.deleteMany({
          where: { paymentId: { in: paymentIds } },
        }),
        db.payment.deleteMany({ where: { id: { in: paymentIds } } }),
        db.auditLog.deleteMany({
          where: {
            entityId: {
              in: [...jobIds, ...invoiceIds, ...equipmentIds, ...bookingIds],
            },
          },
        }),
        db.invoiceLine.deleteMany({ where: { jobId } }),
        db.invoice.deleteMany({ where: { id: { in: invoiceIds } } }),
        db.operatorTimesheet.deleteMany({ where: { jobId } }),
        db.farmerConfirmation.deleteMany({ where: { jobId } }),
        db.jobStatusHistory.deleteMany({ where: { jobId } }),
        db.jobDowntime.deleteMany({ where: { jobId } }),
        db.job.deleteMany({ where: { id: jobId } }),
        db.resourceAllocation.deleteMany({
          where: { bookingId: { in: bookingIds } },
        }),
        db.booking.deleteMany({ where: { id: { in: bookingIds } } }),
        db.equipment.deleteMany({ where: { id: { in: equipmentIds } } }),
      ]);
      await db.$disconnect();
    }, 20000);
    it("uses Member 2's HTTP completion, rolls back all writes on failure, then bills and retries once", async () => {
      const input = await fixture();
      const path = "/api/v1/jobs/" + input.jobId + "/complete";
      await operator.post(path).send({}).expect(501);
      await checkClean(input);
      ports.completeBooking = async (bookingId, _actor, tx) => {
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: "COMPLETED" },
        });
        await tx.resourceAllocation.updateMany({
          where: { bookingId },
          data: { status: "RELEASED" },
        });
      };
      ports.verifiedUsage = {
        record: async (dto, tx) => {
          await verifiedUsage.record(dto, tx);
          throw new HttpError(
            409,
            "TEST_ROLLBACK",
            "Intentional rollback after the last write",
          );
        },
      };
      await operator.post(path).send({}).expect(409);
      await checkClean(input);
      expect(
        (await db.job.findUniqueOrThrow({ where: { id: input.jobId } })).status,
      ).toBe("AWAITING_CONFIRMATION");
      expect(
        (await db.booking.findUniqueOrThrow({ where: { id: input.bookingId } }))
          .status,
      ).toBe("SCHEDULED");
      ports.verifiedUsage = verifiedUsage;
      await operator.post(path).send({}).expect(200);
      await operator.post(path).send({}).expect(200);
      const stored = await db.job.findUniqueOrThrow({
        where: { id: input.jobId },
      });
      expect(stored.usageRecordedAt).toBeTruthy();
      expect(stored.status).toBe("COMPLETED");
      await processOne(completedJob.parse(stored.verifiedUsage));
      const line = await lineFor(input.jobId);
      expect(line.quantity.toFixed()).toBe("4.25");
      expect(line.unitPrice.toFixed()).toBe("850.25");
      expect(line.invoice.issueKey).toBe("job-" + input.jobId);
      expect(line.invoice.status).toBe("ISSUED");
      expect(line.invoice.dueAt!.getTime()).toBeGreaterThan(
        line.invoice.issuedAt!.getTime(),
      );
      expect(await meter(input.equipmentId)).toBe("105");
      const sheet = await db.operatorTimesheet.findUniqueOrThrow({
        where: { jobId: input.jobId },
      });
      expect(sheet.operatorId).toBe(input.operatorId);
      expect(sheet.hours.toFixed()).toBe("4");
      const bill = (await owner.get(base + "/" + line.invoiceId).expect(200))
        .body.data;
      expect(bill.total).toBe("3613.56");
      expect(bill.lines[0]).toMatchObject({
        jobId: input.jobId,
        unit: "HOUR",
        amount: "3613.56",
      });
      expect(
        await db.auditLog.count({
          where: { entityId: input.jobId, action: "finance.usage_recorded" },
        }),
      ).toBe(1);
    }, 15000);

    it("retries a serializable conflict at the transaction boundary and records one charge", async () => {
      const input = await fixture();
      async function deliver() {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            return await db.$transaction(
              (tx) => verifiedUsage.record(input, tx),
              { isolationLevel: "Serializable" },
            );
          } catch (error) {
            const retryable =
              (error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2034") ||
              (error instanceof HttpError &&
                error.code === "RETRY_TRANSACTION");
            if (!retryable || attempt === 2) throw error;
          }
        }
      }
      await Promise.all([deliver(), deliver()]);
      expect(
        await db.invoiceLine.count({ where: { jobId: input.jobId } }),
      ).toBe(1);
      expect(
        await db.operatorTimesheet.count({ where: { jobId: input.jobId } }),
      ).toBe(1);
      expect(await meter(input.equipmentId)).toBe("105");
    });
    it("calculates operator hours without the optional DTO value, but rejects missing approvals", async () => {
      const input = await fixture();
      delete input.operatorWorkingHours;
      await db.jobDowntime.updateMany({
        where: { jobId: input.jobId, engineRunning: true },
        data: { approvedById: null },
      });
      await expect(processOne(input)).rejects.toThrow("approval");
      await checkClean(input);
      await db.jobDowntime.updateMany({
        where: { jobId: input.jobId, engineRunning: true },
        data: { approvedById: ownerId },
      });
      await processOne(input);
      expect(
        (
          await db.operatorTimesheet.findUniqueOrThrow({
            where: { jobId: input.jobId },
          })
        ).hours.toFixed(),
      ).toBe("4");
    });
    it("rolls back the meter on an issue-key collision and refuses a released assignment", async () => {
      const i = await fixture();
      const existing = await db.invoice.create({
        data: {
          farmerId: i.farmerId,
          issueKey: "job-" + i.jobId,
          number: "TEST-" + randomUUID(),
        },
      });
      try {
        await expect(processOne(i)).rejects.toMatchObject({ code: "P2002" });
        expect(await meter(i.equipmentId)).toBe("100");
        expect(
          await db.operatorTimesheet.count({ where: { jobId: i.jobId } }),
        ).toBe(0);
      } finally {
        await db.invoice.delete({ where: { id: existing.id } });
      }
      await db.resourceAllocation.updateMany({
        where: { bookingId: i.bookingId },
        data: { status: "RELEASED" },
      });
      await expect(processOne(i)).rejects.toThrow("eligible");
      await checkClean(i);
    });
    it("handles concurrent deliveries, later meter changes and conflicting retries", async () => {
      const input = await fixture("ACRE");
      await Promise.all([processOne(input), processOne(input)]);
      const l = await lineFor(input.jobId);
      expect(l.quantity.toFixed()).toBe("2.125");
      await db.equipment.update({
        where: { id: input.equipmentId },
        data: { engineHours: "130" },
      });
      const code = "TEST-" + input.equipmentId.slice(0, 12);
      await saveProfile(
        db,
        input.equipmentId,
        code,
        {
          rate: { unit: "ACRE", amount: "995.50" },
          intervalHours: "100",
          lastServiceHours: "100",
          specifications: "Test price change",
        },
        false,
      );
      try {
        await processOne(input);
        expect(await meter(input.equipmentId)).toBe("130");
        await expect(
          processOne({ ...input, operatorWorkingHours: "4.25" }),
        ).rejects.toThrow();
        await expect(
          processOne({ ...input, appliedRentalRate: "999.99" }),
        ).rejects.toThrow();
        expect(
          await db.invoice.count({ where: { issueKey: l.invoice.issueKey } }),
        ).toBe(1);
        expect(
          await db.operatorTimesheet.count({ where: { jobId: input.jobId } }),
        ).toBe(1);
        expect(
          await db.auditLog.count({
            where: { entityId: l.invoiceId, action: "finance.invoice_issued" },
          }),
        ).toBe(1);
        const detail = (await owner.get(base + "/" + l.invoiceId).expect(200))
          .body.data;
        expect(detail.lines[0]).toMatchObject({
          unit: "ACRE",
          unitPrice: "850.25",
          amount: "1806.78",
        });
      } finally {
        await db.systemSetting.delete({
          where: { key: "fleet.asset.v1." + code },
        });
      }
    });
    it("rejects tampered evidence, missing price, stale readings, invalid allocations and unconfirmed work", async () => {
      const i = await fixture();
      for (const bad of [
        { farmerId: randomUUID() },
        { operatorId: randomUUID() },
        { bookingId: randomUUID() },
        { equipmentId: randomUUID() },
        { serviceId: randomUUID() },
        { fieldId: randomUUID() },
        { attachmentId: randomUUID() },
        { endMeter: "99" },
        { startMeter: "101" },
        { actualArea: "3" },
        { billableHours: "5" },
        { nonBillableHours: "0.5" },
        { fuelCost: "100" },
        { appliedRentalRate: "850" },
        { operatorWorkingHours: "5" },
      ]) {
        await expect(processOne({ ...i, ...bad })).rejects.toThrow();
      }
      await db.job.update({
        where: { id: i.jobId },
        data: { startMeter: "99", endMeter: "104" },
      });
      await expect(
        processOne({ ...i, startMeter: "99", endMeter: "104" }),
      ).rejects.toThrow("meter");
      await db.job.update({
        where: { id: i.jobId },
        data: { startMeter: "100", endMeter: "105" },
      });
      await db.booking.update({
        where: { id: i.bookingId },
        data: { appliedRentalRate: null },
      });
      await expect(processOne(i)).rejects.toThrow("rate");
      await db.booking.update({
        where: { id: i.bookingId },
        data: { appliedRentalRate: "850.25", status: "CANCELLED" },
      });
      await expect(processOne(i)).rejects.toThrow("eligible");
      await db.farmerConfirmation.update({
        where: { jobId: i.jobId },
        data: { status: "DISPUTED" },
      });
      await expect(processOne(i)).rejects.toThrow("acknowledgement");
      await checkClean(i);
    }, 15000);
    it("groups distinct jobs only once and detects reused or duplicate lines", async () => {
      const a = await fixture(),
        b = await fixture("ACRE");
      await expect(batch([a, a])).rejects.toThrow("distinct");
      const id = await batch([a, b]);
      expect(await batch([b, a])).toBe(id);
      expect(await db.invoiceLine.count({ where: { invoiceId: id } })).toBe(2);
      await expect(processOne(a)).rejects.toThrow();
      const detail = (await owner.get(base + "/" + id).expect(200)).body.data;
      expect(detail.lines).toHaveLength(2);
      expect(detail.total).toBe("5420.34");
    });
    it("serializes two distinct jobs competing for the same meter", async () => {
      const one = await fixture(),
        two = await fixture("HOUR", one.equipmentId);
      const results = await Promise.allSettled([
        processOne(one),
        processOne(two),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await meter(one.equipmentId)).toBe("105");
      expect(
        await db.invoiceLine.count({
          where: { jobId: { in: [one.jobId, two.jobId] } },
        }),
      ).toBe(1);
    });
    it("scopes lists, summaries, details and voids, and counts only posted allocations", async () => {
      const i = await fixture();
      await processOne(i);
      const { invoiceId, invoice } = await lineFor(i.jobId);
      for (const status of ["PENDING", "POSTED", "REVERSED"] as const) {
        const p = await db.payment.create({
          data: {
            status,
            idempotencyKey: randomUUID(),
            farmerId: i.farmerId,
            method: "CASH",
            amount: "100",
            paidAt: new Date(),
            paymentAllocation_payment: { create: { invoiceId, amount: "100" } },
          },
        });
        paymentIds.push(p.id);
      }
      const uri = base + "/" + invoiceId;
      const q = {
        q: invoice.number.toLowerCase(),
        status: "ISSUED",
        limit: 1,
        from: "2020-01-01",
        to: "2099-01-01",
      };
      const rows = await farmer.get(base).query(q).expect(200);
      expect(rows.body.meta.total).toBe(1);
      expect(rows.body.data[0].outstanding).toBe("3513.56");
      expect(
        (await farmer.get(base).query({ ...q, page: 2 })).body.data,
      ).toHaveLength(0);
      const detail = (await farmer.get(uri).expect(200)).body.data;
      expect(detail.canVoid).toBe(false);
      expect(
        (await owner.get(base).query({ q: detail.farmer.name })).body.meta
          .total,
      ).toBeGreaterThan(0);
      expect(
        (await farmer.get(base + "/summary").query(q)).body.data,
      ).toMatchObject({
        invoiced: "3613.56",
        collected: "100.00",
        outstanding: "3513.56",
      });
      expect(
        (await other.get(base + "/summary").query(q)).body.data.invoiced,
      ).toBe("0.00");
      expect((await other.get(base).query(q)).body.meta.total).toBe(0);
      await other.get(uri).expect(404);
      await farmer.get(base).query({ farmerId: i.farmerId }).expect(400);
      await farmer
        .post(uri + "/void")
        .send({ reason: "Invalid request" })
        .expect(403);
      await owner
        .post(uri + "/void")
        .send({ reason: "Allocated invoice" })
        .expect(409);
      await request(app).get(uri).expect(401);
      await operator.get(base + "/summary").expect(403);
      await operator.get(uri).expect(403);
      expect(
        (await owner.get(base).query({ ...q, to: "2021-01-01" })).body.meta
          .total,
      ).toBe(0);
    });
    it("voids an unpaid charge once, preserves job history and excludes it from farmer views", async () => {
      const i = await fixture();
      await processOne(i);
      const l = await lineFor(i.jobId);
      const uri = base + "/" + l.invoiceId;
      for (let n = 0; n < 2; n++)
        await owner
          .post(uri + "/void")
          .send({ reason: "Development cancellation" })
          .expect(200);
      await farmer.get(uri).expect(404);
      await processOne(i);
      expect((await lineFor(i.jobId)).invoice.status).toBe("VOID");
      expect(
        await db.auditLog.count({
          where: { entityId: l.invoiceId, action: "finance.invoice_voided" },
        }),
      ).toBe(1);
    });
  },
);

import {
  bindApplicationPorts,
  resetApplicationPortsForTest,
} from "../../lib/bootstrap.js";
import { HttpError } from "../../utils/http.js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { completedJob, type CompletedJob } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { app } from "../../app.js";
import { ports } from "../jobs/execution.js";
import { saveProfile } from "../fleet/fleet.profile.js";
import { verifiedUsageAdapter as verifiedUsage } from "../../lib/verified-usage.js";
import { verifyUsage, source } from "./usage-validation.js";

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
async function complete(i: CompletedJob) {
  await operator
    .post("/api/v1/jobs/" + i.jobId + "/complete")
    .send({})
    .expect(200);
  return lineFor(i.jobId);
}
const issue = (invoiceId: string) =>
  owner.post(base + "/" + invoiceId + "/issue").send({});
async function processOne(i: CompletedJob) {
  const l = await complete(i);
  if (l.invoice.status === "DRAFT") await issue(l.invoiceId).expect(200);
}
const check = async (i: CompletedJob) =>
  verifyUsage(
    await db.job.findUniqueOrThrow({ where: { id: i.jobId }, include: source }),
    i,
  );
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
      where: { entityId: jobId, action: "VERIFIED_USAGE_RECORDED" },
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
      bindApplicationPorts();
    }, 30000);
    afterAll(async () => {
      resetApplicationPortsForTest();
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
        db.bookingStatusHistory.deleteMany({
          where: { bookingId: { in: bookingIds } },
        }),
        db.booking.deleteMany({ where: { id: { in: bookingIds } } }),
        db.maintenanceRecord.deleteMany({
          where: { equipmentId: { in: equipmentIds } },
        }),
        db.equipment.deleteMany({ where: { id: { in: equipmentIds } } }),
      ]);
      await db.$disconnect();
    }, 20000);
    it("uses Member 2's HTTP completion, rolls back all writes on failure, then bills and retries once", async () => {
      const input = await fixture();
      const path = "/api/v1/jobs/" + input.jobId + "/complete";
      resetApplicationPortsForTest();
      await operator.post(path).send({}).expect(501);
      await checkClean(input);
      bindApplicationPorts();
      expect(ports.verifiedUsage).toBe(verifiedUsage);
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
      completedJob.parse(stored.verifiedUsage);
      const draft = await lineFor(input.jobId);
      expect(draft.invoice.status).toBe("DRAFT");
      await farmer.get(base + "/" + draft.invoiceId).expect(404);
      await farmer
        .post(base + "/" + draft.invoiceId + "/issue")
        .send({})
        .expect(403);
      await issue(draft.invoiceId).expect(200);
      await issue(draft.invoiceId).expect(200);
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
          where: { entityId: input.jobId, action: "VERIFIED_USAGE_RECORDED" },
        }),
      ).toBe(1);
    }, 15000);

    it("settles a completed job and pays four working hours once", async () => {
      const job = await fixture();
      await processOne(job);
      const line = await lineFor(job.jobId);
      const key = randomUUID();
      const first = {
        idempotencyKey: key,
        farmerId: job.farmerId,
        amount: "1000",
        method: "CASH",
        allocations: [{ invoiceId: line.invoiceId, amount: "1000" }],
      };
      const result = await owner
        .post("/api/v1/payments")
        .send(first)
        .expect(201);
      paymentIds.push(result.body.data.id);
      await owner.post("/api/v1/payments").send(first).expect(201);
      expect(
        (await farmer.get(base + "/" + line.invoiceId)).body.data.outstanding,
      ).toBe("2613.56");
      const second = await owner
        .post("/api/v1/payments")
        .send({
          ...first,
          idempotencyKey: randomUUID(),
          amount: "2613.56",
          allocations: [{ invoiceId: line.invoiceId, amount: "2613.56" }],
        })
        .expect(201);
      paymentIds.push(second.body.data.id);
      expect(
        (await farmer.get(base + "/" + line.invoiceId)).body.data.outstanding,
      ).toBe("0.00");
      // Move just the fixture into a dedicated historical payroll period after billing.
      const from = job.actualEnd!.slice(0, 10),
        payrollId = randomUUID();
      await db.job.update({
        where: { id: job.jobId },
        data: { completedAt: new Date(job.actualEnd!) },
      });
      const approve = {
        key: payrollId,
        operatorId: job.operatorId,
        from,
        to: from,
      };
      try {
        await operator.post("/api/v1/payroll").send(approve).expect(403);
        await owner.post("/api/v1/payroll").send(approve).expect(200);
        await owner
          .post("/api/v1/payroll")
          .send({ ...approve, key: randomUUID() })
          .expect(409);
        const sheet = await db.operatorTimesheet.findUniqueOrThrow({
          where: { jobId: job.jobId },
        });
        expect(sheet.payrollId).toBe(payrollId);
        expect(sheet.hours.toFixed()).toBe("4");
        const pay = () =>
          owner
            .post("/api/v1/payroll/pay")
            .send({ key: randomUUID(), payrollId });
        await pay().expect(200);
        await pay().expect(409);
      } finally {
        await db.operatorTimesheet.updateMany({
          where: { payrollId },
          data: { payrollId: null },
        });
        await db.payrollRecord.deleteMany({ where: { id: payrollId } });
        await db.auditLog.deleteMany({
          where: { entityId: { in: [payrollId, ...paymentIds] } },
        });
      }
    }, 20000);
    it("serializes concurrent issue requests, retaining one charge and audit", async () => {
      const i = await fixture();
      const l = await complete(i);
      const responses = await Promise.all([
        issue(l.invoiceId),
        issue(l.invoiceId),
      ]);
      expect(responses.some((r) => r.status === 200)).toBe(true);
      await issue(l.invoiceId).expect(200);
      expect(
        await db.auditLog.count({
          where: { entityId: l.invoiceId, action: "finance.invoice_issued" },
        }),
      ).toBe(1);
      expect(await db.invoiceLine.count({ where: { jobId: i.jobId } })).toBe(1);
      expect(
        await db.operatorTimesheet.count({ where: { jobId: i.jobId } }),
      ).toBe(1);
    });
    it("derives working time independently and blocks unapproved deductions", async () => {
      const i = await fixture();
      delete i.operatorWorkingHours;
      expect((await check(i)).worked.toFixed()).toBe("4");
      const l = await complete(i);
      await db.jobDowntime.updateMany({
        where: { jobId: i.jobId, engineRunning: true },
        data: { approvedById: null },
      });
      await issue(l.invoiceId).expect(409);
    });
    it("refuses released work before completion and a conflicting line after completion", async () => {
      const i = await fixture();
      await db.resourceAllocation.updateMany({
        where: { bookingId: i.bookingId },
        data: { status: "RELEASED" },
      });
      await expect(check(i)).rejects.toThrow("eligible");
      await db.resourceAllocation.updateMany({
        where: { bookingId: i.bookingId },
        data: { status: "ACTIVE" },
      });
      const l = await complete(i);
      await db.invoiceLine.update({
        where: { id: l.id },
        data: { unitPrice: "1" },
      });
      await issue(l.invoiceId).expect(409);
      expect((await lineFor(i.jobId)).invoice.status).toBe("DRAFT");
    });
    it("preserves per-acre rates after later price and meter changes", async () => {
      const i = await fixture("ACRE");
      const l = await complete(i);
      expect(l.quantity.toFixed()).toBe("2.125");
      await db.equipment.update({
        where: { id: i.equipmentId },
        data: { engineHours: "130" },
      });
      const code = "TEST-" + i.equipmentId.slice(0, 12);
      await saveProfile(
        db,
        i.equipmentId,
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
        await processOne(i);
        expect(await meter(i.equipmentId)).toBe("130");
        expect(
          (await owner.get(base + "/" + l.invoiceId).expect(200)).body.data
            .lines[0],
        ).toMatchObject({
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
        await expect(check({ ...i, ...bad })).rejects.toThrow();
      }
      await db.booking.update({
        where: { id: i.bookingId },
        data: { appliedRentalRate: null },
      });
      await expect(check(i)).rejects.toThrow("rate");
      await db.booking.update({
        where: { id: i.bookingId },
        data: { appliedRentalRate: "850.25", status: "CANCELLED" },
      });
      await expect(check(i)).rejects.toThrow("eligible");
      await db.farmerConfirmation.update({
        where: { jobId: i.jobId },
        data: { status: "DISPUTED" },
      });
      await expect(check(i)).rejects.toThrow("acknowledgement");
      await checkClean(i);
    }, 15000);
    it("issues a consolidated same-farmer draft and preserves unique job links", async () => {
      const a = await complete(await fixture()),
        b = await complete(await fixture("ACRE"));
      await db.invoiceLine.update({
        where: { id: b.id },
        data: { invoiceId: a.invoiceId },
      });
      await issue(a.invoiceId).expect(200);
      await issue(b.invoiceId).expect(409);
      const detail = (await owner.get(base + "/" + a.invoiceId).expect(200))
        .body.data;
      expect(detail.lines).toHaveLength(2);
      expect(detail.total).toBe("5420.34");
      await db.invoice.delete({ where: { id: b.invoiceId } });
    });
    it("rejects a meter below the recorded end and a conflicting timesheet", async () => {
      const i = await fixture();
      const l = await complete(i);
      await db.equipment.update({
        where: { id: i.equipmentId },
        data: { engineHours: "104" },
      });
      await issue(l.invoiceId).expect(409);
      await db.equipment.update({
        where: { id: i.equipmentId },
        data: { engineHours: "105" },
      });
      await db.operatorTimesheet.update({
        where: { jobId: i.jobId },
        data: { hours: "4.25" },
      });
      await issue(l.invoiceId).expect(409);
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

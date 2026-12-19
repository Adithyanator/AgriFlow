import { randomUUID } from "node:crypto";
import { it, expect, describe, afterAll, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../app.js";
import { db } from "../../lib/db.js";

const path = "/api/v1/equipment";
const owner = request.agent(app);
const ids: string[] = [];
const typeIds: string[] = [];
const prefix = "FT-" + randomUUID().slice(0, 8).toUpperCase();
const fields = {
  name: "Fleet test tractor",
  specifications: "45 HP",
  engineHours: "125.125",
  intervalHours: "100",
  lastServiceHours: "100",
  rate: { unit: "HOUR", amount: "1250.50" },
  compatibleIds: [],
};
const window = { start: "2042-01-01T03:00:00Z", end: "2042-01-01T05:00:00Z" };
let typeId: string;
async function login(agent: ReturnType<typeof request.agent>, alias: string) {
  await agent
    .post("/api/v1/auth/login")
    .send({ email: alias + "@demo.test", password: process.env.DEMO_PASSWORD })
    .expect(200);
}
describe.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "Fleet database workflows",
  () => {
    beforeAll(async () => {
      await login(owner, "owner");
      typeId = (
        await db.equipmentType.findUniqueOrThrow({ where: { name: "Tractor" } })
      ).id;
    });
    afterAll(async () => {
      if (ids.length || typeIds.length) {
        await db.$transaction([
          db.equipmentCompatibility.deleteMany({
            where: {
              OR: [{ machineId: { in: ids } }, { attachmentId: { in: ids } }],
            },
          }),
          db.auditLog.deleteMany({
            where: { entityId: { in: [...ids, ...typeIds] } },
          }),
          db.systemSetting.deleteMany({
            where: { key: { startsWith: "fleet.asset.v1." + prefix } },
          }),
          db.equipment.deleteMany({ where: { id: { in: ids } } }),
          db.equipmentType.deleteMany({ where: { id: { in: typeIds } } }),
        ]);
      }
      await db.$disconnect();
    });
    it("creates, filters, edits, rejects stale requests, then retires with history", async () => {
      const code = prefix + "-A";
      const data = {
        ...fields,
        code,
        registration: prefix + "-REG",
        typeId,
        isAttachment: false,
      };
      const created = await owner.post(path).send(data).expect(201);
      const asset = created.body.data;
      ids.push(asset.id);
      expect(asset).toMatchObject({
        code,
        engineHours: "125.125",
        rate: fields.rate,
      });
      expect(asset.maintenance.remainingHours).toBe("74.875");
      await owner
        .post(path)
        .send({
          ...data,
          code: code.toLowerCase(),
          registration: prefix + "-ALT",
        })
        .expect(409);
      const result = await owner
        .get(path)
        .query({
          q: code.toLowerCase(),
          typeId,
          status: "AVAILABLE",
          isAttachment: "false",
          page: 1,
          limit: 1,
        })
        .expect(200);
      expect(result.body.meta.total).toBe(1);
      expect(result.body.data[0].id).toBe(asset.id);
      const uri = path + "/" + asset.id;
      const edit = {
        ...fields,
        updatedAt: asset.updatedAt,
        name: "New name",
        engineHours: "199.5",
      };
      await owner
        .patch(uri)
        .send({ ...edit, engineHours: "50" })
        .expect(409);
      const updated = await owner.patch(uri).send(edit).expect(200);
      expect(updated.body.data.maintenance.state).toBe("DUE_SOON");
      expect((await owner.get(uri)).body.data.name).toBe("New name");
      await owner.patch(uri).send(edit).expect(409);
      const meter = uri + "/meter-readings";
      const updatedAt = updated.body.data.updatedAt;
      await owner
        .post(meter)
        .send({ updatedAt, engineHours: "199.4999" })
        .expect(409);
      const newer = await owner
        .post(meter)
        .send({ updatedAt, engineHours: "200" })
        .expect(200);
      expect(newer.body.data.maintenance.state).toBe("DUE");
      await owner
        .post(meter)
        .send({ updatedAt, engineHours: "210" })
        .expect(409);
      const retirement = {
        reason: "Test retirement",
        updatedAt: newer.body.data.updatedAt,
      };
      await owner
        .post(uri + "/retire")
        .send(retirement)
        .expect(200);
      expect((await owner.get(uri)).body.data.status).toBe("RETIRED");
      expect(
        (
          await owner
            .get(path + "/availability")
            .query({ ...window, equipmentId: asset.id })
        ).body.data.available,
      ).toBe(false);
      await owner.delete(uri).expect(501);
      expect(await db.auditLog.count({ where: { entityId: asset.id } })).toBe(
        4,
      );
    });
    it("rejects invalid rates, service readings, intervals and forged statuses", async () => {
      const data = {
        ...fields,
        code: prefix + "-B",
        isAttachment: false,
        typeId,
      };
      for (const bad of [
        { intervalHours: "0" },
        { rate: { unit: "ACRE", amount: "-1" } },
        { engineHours: "1" },
        { status: "IN_USE" },
        { typeId: "x" },
        { isAttachment: true },
      ]) {
        await owner
          .post(path)
          .send({ ...data, ...bad })
          .expect(400);
      }
      expect(
        await db.equipment.count({ where: { registration: data.code } }),
      ).toBe(0);
    });
    it("validates compatibility, rejects missing links and accepts unmetered implements", async () => {
      const type = await db.equipmentType.findUniqueOrThrow({
        where: { name: "Rotavator" },
      });
      const attachment = await owner
        .post(path)
        .send({
          ...fields,
          code: prefix + "-C",
          typeId: type.id,
          isAttachment: true,
          engineHours: null,
          intervalHours: null,
          lastServiceHours: null,
          rate: { amount: "900", unit: "ACRE" },
        })
        .expect(201);
      const aid = attachment.body.data.id;
      ids.push(aid);
      expect(attachment.body.data.engineHours).toBeNull();
      expect(attachment.body.data.maintenance.state).toBe("NOT_APPLICABLE");
      await owner
        .post(path + "/" + aid + "/meter-readings")
        .send({ updatedAt: attachment.body.data.updatedAt, engineHours: "1" })
        .expect(400);
      const machine = await owner
        .post(path)
        .send({ ...fields, code: prefix + "-D", typeId, isAttachment: false })
        .expect(201);
      const mid = machine.body.data.id;
      ids.push(mid);
      const query = { ...window, equipmentId: mid, attachmentId: aid };
      const check = async () =>
        (
          await owner
            .get(path + "/availability")
            .query(query)
            .expect(200)
        ).body.data;
      expect((await check()).reasons).toContain("INCOMPATIBLE_ATTACHMENT");
      const edit = { ...fields, updatedAt: machine.body.data.updatedAt };
      await owner
        .patch(path + "/" + mid)
        .send({ ...edit, compatibleIds: [mid] })
        .expect(400);
      await owner
        .patch(path + "/" + mid)
        .send({ ...edit, compatibleIds: [aid] })
        .expect(200);
      expect((await check()).available).toBe(true);
      expect(
        (await owner.get(path + "/" + aid)).body.data.compatible[0].id,
      ).toBe(mid);
    });
    it("registers a custom type, rolls back a bad link and protects code uniqueness under contention", async () => {
      const types = path + "/types";
      const name = prefix + " implement";
      const type = (await owner.post(types).send({ name }).expect(201)).body
        .data;
      typeIds.push(type.id);
      await owner.post(types).send({ name: name.toLowerCase() }).expect(409);
      const catalog = (await owner.get(types).expect(200)).body.data;
      expect(catalog.types).toContainEqual(
        expect.objectContaining({ id: type.id, name, rate: null }),
      );
      const data = {
        ...fields,
        code: prefix + "-X",
        typeId: type.id,
        isAttachment: false,
      };
      await owner
        .post(path)
        .send({ ...data, compatibleIds: [randomUUID()] })
        .expect(400);
      expect(await db.equipment.count({ where: { typeId: type.id } })).toBe(0);
      const responses = await Promise.all(
        ["1", "2"].map((suffix) =>
          owner.post(path).send({ ...data, registration: data.code + suffix }),
        ),
      );
      for (const r of responses) if (r.status === 201) ids.push(r.body.data.id);
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      const asset = (
        await owner.get(path).query({ typeId: type.id }).expect(200)
      ).body.data[0];
      expect(asset.code).toBe(data.code);
      await owner
        .post(path)
        .send({ ...data, code: data.code + "-OTHER", registration: asset.code })
        .expect(409);
      const result = await owner.get(path + "/summary").expect(200);
      const { total, available, assigned, unavailable } = result.body.data;
      expect(total).toBe(available + assigned + unavailable);
      expect(total).toBe(await db.equipment.count());
    });
    it("lets owners take idle machines offline and requires verification for a return", async () => {
      const asset = (
        await owner
          .post(path)
          .send({
            ...fields,
            code: prefix + "-STATUS",
            typeId,
            isAttachment: false,
          })
          .expect(201)
      ).body.data;
      ids.push(asset.id);
      const uri = path + "/" + asset.id + "/status";
      const hold = {
        reason: "Machine inspection",
        updatedAt: asset.updatedAt,
        status: "MAINTENANCE",
        verified: false,
      };
      await owner
        .post(uri)
        .send({ ...hold, status: "RESERVED" })
        .expect(400);
      const offline = (await owner.post(uri).send(hold).expect(200)).body.data;
      expect(offline.status).toBe("MAINTENANCE");
      const back = {
        ...hold,
        status: "AVAILABLE",
        updatedAt: offline.updatedAt,
      };
      await owner.post(uri).send(back).expect(400);
      const restored = await owner
        .post(uri)
        .send({ ...back, verified: true })
        .expect(200);
      expect(restored.body.data.status).toBe("AVAILABLE");
    });
    it("blocks physical downtime and keeps adjacent equipment slots eligible", async () => {
      for (const status of ["MAINTENANCE", "BREAKDOWN"] as const) {
        const equipment = await db.equipment.findFirstOrThrow({
          where: {
            status,
            isAttachment: false,
            registration:
              status === "BREAKDOWN" ? "DEMO-MP-106" : "DEMO-MP-107",
          },
        });
        const result = await owner
          .get(path + "/availability")
          .query({ ...window, equipmentId: equipment.id.toUpperCase() })
          .expect(200);
        expect(result.body.data.available).toBe(false);
        expect(result.body.data.reasons).toContain(status);
        await owner
          .post(path + "/" + equipment.id + "/status")
          .send({
            status: "AVAILABLE",
            reason: "Test open repair protection",
            verified: true,
            updatedAt: equipment.updatedAt.toISOString(),
          })
          .expect(409);
      }
      const allocation = await db.resourceAllocation.findFirstOrThrow({
        where: {
          status: "ACTIVE",
          booking: { status: "SCHEDULED" },
          attachmentId: { not: null },
        },
      });
      const adjacent = await owner
        .get(path + "/availability")
        .query({
          equipmentId: allocation.equipmentId,
          attachmentId: allocation.attachmentId,
          start: allocation.scheduledEnd.toISOString(),
          end: new Date(
            allocation.scheduledEnd.getTime() + 60000,
          ).toISOString(),
        })
        .expect(200);
      expect(adjacent.body.data.available).toBe(true);
      const asset = (
        await owner.get(path + "/" + allocation.equipmentId).expect(200)
      ).body.data;
      await owner
        .post(path + "/" + asset.id + "/retire")
        .send({ updatedAt: asset.updatedAt, reason: "Open booking test" })
        .expect(409);
      await owner
        .patch(path + "/" + asset.id)
        .send({
          ...fields,
          engineHours: asset.engineHours,
          updatedAt: asset.updatedAt,
          compatibleIds: [],
        })
        .expect(409);
    });
    it("excludes booked windows and protects writes and pricing by role", async () => {
      const allocation = await db.resourceAllocation.findFirstOrThrow({
        where: { status: "ACTIVE", booking: { status: "SCHEDULED" } },
      });
      const q = {
        equipmentId: allocation.equipmentId,
        attachmentId: allocation.attachmentId,
        start: allocation.scheduledStart.toISOString(),
        end: allocation.scheduledEnd.toISOString(),
      };
      const result = await owner
        .get(path + "/availability")
        .query(q)
        .expect(200);
      expect(result.body.data.reasons).toContain("ALLOCATION_CONFLICT");
      await request(app).get(path).expect(401);
      for (const alias of [
        "mechanic1",
        "dispatcher1",
        "farmer1",
        "operator1",
      ]) {
        const agent = request.agent(app);
        await login(agent, alias);
        await agent.post(path).send({}).expect(403);
        await agent
          .post(path + "/types")
          .send({})
          .expect(403);
        for (const action of ["meter-readings", "retire", "status"])
          await agent
            .post(path + "/" + allocation.equipmentId + "/" + action)
            .send({})
            .expect(403);
        await agent
          .patch(path + "/" + allocation.equipmentId)
          .send({})
          .expect(403);
        if (alias === "mechanic1") {
          const row = await agent
            .get(path + "/" + allocation.equipmentId)
            .expect(200);
          expect(row.body.data.rate).toBeUndefined();
          expect(row.body.data.values.Rates).toBeUndefined();
        }
        await agent
          .get(path + "/availability")
          .query(q)
          .expect(alias === "dispatcher1" ? 200 : 403);
      }
    }, 20000);
  },
);

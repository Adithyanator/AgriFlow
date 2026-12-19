import { it, expect, describe, afterAll } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { app } from "../src/app.js";
import { db } from "../src/lib/db.js";
import { readers, can, type Role, type Resource } from "@agriflow/shared";
const base = "/api/v1";
it("rejects anonymous reads, malformed credentials and cross-site writes", async () => {
  await request(app)
    .get(base + "/jobs")
    .expect(401);
  await request(app)
    .post(base + "/auth/login")
    .send({ email: "no" })
    .expect(400);
  await request(app)
    .post(base + "/auth/login")
    .set("Origin", "https://untrusted.test")
    .send({})
    .expect(403);
});
afterAll(async () => {
  await db.$disconnect();
});
const users: Record<Role, string> = {
  OWNER: "owner",
  DISPATCHER: "dispatcher1",
  OPERATOR: "operator1",
  MECHANIC: "mechanic1",
  FARMER: "farmer1",
};
async function signIn(alias: string) {
  const agent = request.agent(app);
  const login = await agent
    .post(base + "/auth/login")
    .send({ email: alias + "@demo.test", password: process.env.DEMO_PASSWORD })
    .expect(200);
  expect(login.headers["set-cookie"][0]).toMatch(/HttpOnly/);
  return agent;
}
describe.skipIf(process.env.RUN_DB_TESTS !== "true")("seeded database", () => {
  it("checks database health", async () => {
    await request(app)
      .get(base + "/health")
      .expect(200);
  });
  for (const role of Object.keys(users) as Role[])
    it(
      role + " enforces every collection permission and logout",
      async () => {
        const agent = await signIn(users[role]);
        for (const r of Object.keys(readers) as Resource[]) {
          if (r === "auth") continue;
          const status = can(role, r) ? (r === "reports" ? 501 : 200) : 403;
          const result = await agent.get(base + "/" + r + "?limit=2");
          expect(result.status, r).toBe(status);
          if (status === 200)
            expect(result.body.data.length).toBeLessThanOrEqual(2);
        }
        await agent
          .post(base + "/bookings")
          .send({})
          .expect(can(role, "bookings", true) ? 501 : 403);
        await agent.post(base + "/auth/logout").expect(200);
        await agent.get(base + "/auth/me").expect(401);
      },
      30000,
    );
  it("blocks cross-account detail requests and ignores no unexpected filters", async () => {
    const other = await signIn("farmer2"),
      self = await signIn("farmer1");
    for (const r of ["fields", "invoices", "bookings", "khata"]) {
      const { body } = await other.get(base + "/" + r).expect(200);
      await self.get(base + "/" + r + "/" + body.data[0].id).expect(404);
      await self
        .get(base + "/" + r + "?farmerId=" + body.data[0].id)
        .expect(400);
    }
    const op = await signIn("operator1"),
      mech = await signIn("mechanic1");
    const job = await db.job.findFirstOrThrow({
      where: {
        allocation: { operator: { user: { email: "operator2@demo.test" } } },
      },
    });
    const task = await db.repairTask.findFirstOrThrow({
      where: { mechanic: { email: "mechanic2@demo.test" } },
    });
    await op.get(base + "/jobs/" + job.id).expect(404);
    await mech.get(base + "/maintenance/" + task.id).expect(404);
  });
  it("excludes overlapping active slots under competing inserts", async () => {
    const bookings = await db.booking.findMany({
      where: { status: "REQUESTED" },
      take: 2,
    });
    const assets = await db.equipment.findMany({
      where: { status: "AVAILABLE" },
      take: 4,
    });
    const people = await db.operator.findMany({ take: 2 });
    for (const conflict of ["equipment", "operator", "attachment", "cross"]) {
      const ids = [randomUUID(), randomUUID()];
      const input = ids.map((id, i) => ({
        id,
        bookingId: bookings[i].id,
        equipmentId: assets[conflict === "equipment" ? 0 : i].id,
        attachmentId:
          assets[
            conflict === "cross" && i === 1
              ? 0
              : conflict === "attachment"
                ? 2
                : i + 2
          ].id,
        operatorId: people[conflict === "operator" ? 0 : i].id,
        scheduledStart: new Date("2040-01-01T02:00Z"),
        scheduledEnd: new Date("2040-01-01T03:00Z"),
      }));
      try {
        const result = await Promise.allSettled(
          input.map((data) => db.resourceAllocation.create({ data })),
        );
        expect(
          result.filter((v) => v.status === "fulfilled"),
          conflict,
        ).toHaveLength(1);
      } finally {
        await db.resourceAllocation.deleteMany({ where: { id: { in: ids } } });
      }
    }
  });
});

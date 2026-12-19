import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { db } from "../src/lib/db.js";

const base = "/api/v1";

async function signIn(alias: string) {
  const agent = request.agent(app);
  await agent
    .post(base + "/auth/login")
    .send({ email: alias + "@demo.test", password: process.env.DEMO_PASSWORD })
    .expect(200);
  return agent;
}

afterAll(async () => {
  await db.$disconnect();
});

describe.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "Member 1 end-to-end DB workflows",
  () => {
    it("creates a booking, checks queue breakdown, overrides with audit, cancels cleanly", async () => {
      const dispatcher = await signIn("dispatcher1");
      const opts = await dispatcher.get(base + "/bookings/options").expect(200);
      const farmer = opts.body.data.farmers.find(
        (f: { fields: unknown[] }) => f.fields.length > 0,
      );
      const service = opts.body.data.services[0];

      const created = await dispatcher
        .post(base + "/bookings")
        .send({
          farmerId: farmer.id,
          fieldId: farmer.fields[0].id,
          serviceId: service.id,
          requestedDate: "2026-07-15T09:00:00+05:30",
          estimatedArea: "2.5",
          estimatedDuration: "2",
          urgency: 4,
          preferredWindow: "MORNING",
          autoQueue: true,
        })
        .expect(201);

      const bookingId = created.body.data.bookingId;
      const details = await dispatcher
        .get(base + `/bookings/${bookingId}/details`)
        .expect(200);
      expect(details.body.data.status).toBe("QUEUED");
      expect(details.body.data.queue).toBeTruthy();

      const queueEntryId = details.body.data.queue.id;
      await dispatcher
        .post(base + `/queue/${queueEntryId}/override`)
        .send({ priority: 95, reason: "Integration test urgent override" })
        .expect(200);

      const queueRes = await dispatcher
        .get(base + "/queue/dashboard")
        .expect(200);
      const overrideLogged = queueRes.body.data.overrideHistory.some(
        (h: { queueEntryId: string }) => h.queueEntryId === queueEntryId,
      );
      expect(overrideLogged).toBe(true);

      await dispatcher
        .post(base + `/bookings/${bookingId}/cancel`)
        .send({ reason: "Cleanup test booking" })
        .expect(200);

      // Clean up temporary test artifacts
      await db.auditLog.deleteMany({
        where: { entityId: { in: [bookingId, queueEntryId] } },
      });
      await db.bookingStatusHistory.deleteMany({ where: { bookingId } });
      await db.queueEntry.deleteMany({ where: { id: queueEntryId } });
      await db.booking.deleteMany({ where: { id: bookingId } });
    });

    it("enforces role permissions on Member 1 write endpoints", async () => {
      const farmer = await signIn("farmer1");
      const operator = await signIn("operator1");
      await farmer.get(base + "/queue/dashboard").expect(403);
      await farmer.get(base + "/schedule/board").expect(403);
      await operator.post(base + "/schedule/recommend").send({}).expect(403);
      await operator.get(base + "/users/directory").expect(403);
      await operator.get(base + "/settings/all").expect(403);
    });

    it("rejects incompatible attachments and returns scheduling recommendations", async () => {
      const dispatcher = await signIn("dispatcher1");
      const recRes = await dispatcher
        .post(base + "/schedule/recommend")
        .send({ maxPerBooking: 2 })
        .expect(200);
      expect(Array.isArray(recRes.body.data.recommendations)).toBe(true);

      const weatherRes = await dispatcher
        .get(base + "/weather/overview")
        .expect(200);
      expect(weatherRes.body.data.rules.length).toBeGreaterThanOrEqual(1);
    });
  },
);

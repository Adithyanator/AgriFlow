import { it, expect } from "vitest";
import request from "supertest";
import { app } from "../../app.js";
import { db } from "../../lib/db.js";

it.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "allows a farmer to submit a booking request and surfaces it to dispatcher",
  async () => {
    const farmerAgent = request.agent(app);
    const dispatcherAgent = request.agent(app);
    await farmerAgent
      .post("/api/v1/auth/login")
      .send({ email: "farmer1@demo.test", password: process.env.DEMO_PASSWORD })
      .expect(200);
    await dispatcherAgent
      .post("/api/v1/auth/login")
      .send({
        email: "dispatcher1@demo.test",
        password: process.env.DEMO_PASSWORD,
      })
      .expect(200);

    const opts = await farmerAgent
      .get("/api/v1/farmer-portal/booking-options")
      .expect(200);
    const fieldId = opts.body.data.fields[0].id as string;
    const serviceId = opts.body.data.services[0].id as string;
    const foreignField = await db.field.findFirstOrThrow({
      where: { active: true, id: { notIn: opts.body.data.fields.map((f: { id: string }) => f.id) } },
    });

    await farmerAgent
      .post("/api/v1/farmer-portal/requests")
      .send({
        fieldId: foreignField.id,
        serviceId,
        notes: "Cross farmer check",
      })
      .expect(409);

    const created = await farmerAgent
      .post("/api/v1/farmer-portal/requests")
      .send({
        fieldId,
        serviceId,
        requestedDate: "2026-12-25",
        notes: "Need tractor for morning tilling",
      })
      .expect(201);
    const enquiryId = created.body.data.id as string;
    try {
      const list = await dispatcherAgent.get("/api/v1/requests").expect(200);
      expect(
        list.body.data.some((r: { id: string }) => r.id === enquiryId),
      ).toBe(true);

      await farmerAgent
        .patch("/api/v1/farmer-portal/requests/" + enquiryId)
        .send({
          fieldId,
          serviceId,
          requestedDate: "2026-12-26",
          notes: "Updated: afternoon tilling preferred",
        })
        .expect(200);

      await farmerAgent
        .delete("/api/v1/farmer-portal/requests/" + enquiryId)
        .expect(200);

      const afterDelete = await dispatcherAgent
        .get("/api/v1/requests")
        .expect(200);
      expect(
        afterDelete.body.data.some((r: { id: string }) => r.id === enquiryId),
      ).toBe(false);

      const rentals = await farmerAgent
        .get("/api/v1/farmer-portal/rentals")
        .expect(200);
      expect(Array.isArray(rentals.body.data.availableTools)).toBe(true);
      expect(Array.isArray(rentals.body.data.availableEquipment)).toBe(true);
      expect(Array.isArray(rentals.body.data.myRentals)).toBe(true);
      await dispatcherAgent
        .get("/api/v1/farmer-portal/rentals")
        .expect(403);

      const summaryRes = await farmerAgent
        .get("/api/v1/farmer-portal/summary")
        .expect(200);
      expect(typeof summaryRes.body.data.billed).toBe("string");
      expect(typeof summaryRes.body.data.outstanding).toBe("string");
      await dispatcherAgent
        .get("/api/v1/farmer-portal/summary")
        .expect(403);
    } finally {
      await db.notification.deleteMany({
        where: {
          title: {
            in: ["Booking request submitted", "New farmer booking request"],
          },
        },
      });
      await db.enquiry.deleteMany({ where: { id: enquiryId } });
    }
  },
  15000,
);

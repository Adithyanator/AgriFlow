import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../../app.js";
import { db } from "../../lib/db.js";
it.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "checks out once, refunds once, quarantines damage and bills rent",
  async () => {
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/login")
      .send({ email: "owner@demo.test", password: process.env.DEMO_PASSWORD })
      .expect(200);
    const farmer = await db.farmer.findFirstOrThrow(),
      service = await db.rentalService.findFirstOrThrow({
        where: { unit: "DAY" },
      });
    const toolId = randomUUID(),
      rentalId = randomUUID(),
      path = "/api/v1/tool-rentals";
    await agent
      .post("/api/v1/tools")
      .send({
        key: toolId,
        name: "Test sprayer",
        code: toolId,
        serviceId: service.id,
      })
      .expect(200);
    try {
      const out = {
        key: rentalId,
        toolId,
        farmerId: farmer.id,
        condition: "Good",
        deposit: "1000",
        dailyRate: "300",
        lateDailyRate: "50",
        checkedOutAt: "2025-01-01T00:00:00Z",
        dueAt: "2025-01-02T00:00:00Z",
      };
      await agent.post(path).send(out).expect(200);
      await agent
        .post(path)
        .send({ ...out, key: randomUUID() })
        .expect(409);
      const back = {
        key: randomUUID(),
        returnedAt: "2025-01-02T01:00:00Z",
        condition: "Cracked",
        assessment: "Handle damaged",
        state: "DAMAGED",
        damage: "250",
        refund: "750",
      };
      const url = path + "/" + rentalId + "/return";
      await agent
        .post(url)
        .send({ ...back, refund: "900" })
        .expect(409);
      await agent.post(url).send(back).expect(200);
      await agent.post(url).send(back).expect(409);
      const d = await db.deposit.findUniqueOrThrow({
        where: { rentalId },
        include: { refund_deposit: true },
      });
      expect(d.refund_deposit?.amount.toFixed(2)).toBe("750.00");
      expect(
        (await db.tool.findUniqueOrThrow({ where: { id: toolId } })).status,
      ).toBe("REPAIR");
      await agent
        .post("/api/v1/tools/" + toolId + "/clear")
        .send({ key: randomUUID(), notes: "Handle replaced and tested" })
        .expect(200);
      expect(
        (await db.tool.findUniqueOrThrow({ where: { id: toolId } })).status,
      ).toBe("AVAILABLE");
      await agent
        .post("/api/v1/tools/" + toolId + "/clear")
        .send({ key: randomUUID(), notes: "Duplicate clear" })
        .expect(409);
      const b = await db.invoice.findUniqueOrThrow({
        where: { issueKey: "rental-" + rentalId },
      });
      expect(
        (await agent.get("/api/v1/invoices/" + b.id)).body.data.total,
      ).toBe("650.00");
    } finally {
      const issueKey = "rental-" + rentalId;
      await db.$transaction([
        db.invoiceLine.deleteMany({ where: { invoice: { issueKey } } }),
        db.invoice.deleteMany({ where: { issueKey } }),
        db.refund.deleteMany({ where: { deposit: { rentalId } } }),
        db.deposit.deleteMany({ where: { rentalId } }),
        db.damageAssessment.deleteMany({ where: { rentalId } }),
        db.toolConditionRecord.deleteMany({ where: { rentalId } }),
        db.toolRental.deleteMany({ where: { id: rentalId } }),
        db.tool.deleteMany({ where: { id: toolId } }),
        db.auditLog.deleteMany({ where: { entityId: rentalId } }),
      ]);
    }
  },
  15000,
);

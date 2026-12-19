import { it, expect } from "vitest";
import { wageTotal } from "../payroll/wages.js";
import { expected } from "./funds.js";
import { randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { db } from "../../lib/db.js";
import request from "supertest";
it("values verified wage hours once at snapshot price", () =>
  expect(wageTotal(["2.5", "1.25"], "99.95").total).toBe("374.81"));
it("calculates the configurable harvester amount", () =>
  expect(expected("2500000", "40")).toBe("1000000.00"));
it.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "records a claim and prevents duplicate EMI payment",
  async () => {
    const a = request.agent(app);
    await a
      .post("/api/v1/auth/login")
      .send({ email: "owner@demo.test", password: process.env.DEMO_PASSWORD })
      .expect(200);
    const equipmentId = (await db.equipment.findFirstOrThrow()).id,
      claimId = randomUUID(),
      loanId = randomUUID(),
      installmentId = randomUUID();
    const post = (path: string, p: object) =>
      a.post("/api/v1/" + path).send({ key: randomUUID(), ...p });
    try {
      await post("subsidies", {
        key: claimId,
        kind: "HARVESTER",
        equipmentId,
        purchase: "2500000",
        percentage: "40",
        documents: "Receipt",
        reference: randomUUID(),
        appliedAt: new Date().toISOString(),
      }).expect(200);
      await post("subsidies/status", {
        claimId,
        status: "RECEIVED",
        amount: "1000",
        notes: "Invalid transition",
      }).expect(409);
      await post("loans", {
        key: loanId,
        equipmentId,
        lender: "Test bank",
        principal: "50000",
      }).expect(200);
      await post("loans/installment", {
        key: installmentId,
        loanId,
        amount: "1000",
        dueAt: new Date().toISOString(),
      }).expect(200);
      await post("loans/pay", { installmentId }).expect(200);
      await post("loans/pay", { installmentId }).expect(409);
    } finally {
      await db.$transaction([
        db.loanInstallment.deleteMany({ where: { id: installmentId } }),
        db.loan.deleteMany({ where: { id: loanId } }),
        db.subsidyClaim.deleteMany({ where: { id: claimId } }),
        db.auditLog.deleteMany({
          where: { entityId: { in: [claimId, loanId, installmentId] } },
        }),
      ]);
    }
  },
);

import { overview } from "../dashboard/overview.js";
import { listdashboard } from "../dashboard/dashboard.service.js";
import { Money } from "./invoice-math.js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Account } from "@agriflow/shared";
import { db } from "../../lib/db.js";
import { recordPayment } from "./finance.service.js";
import {
  ledger,
  farmerChoices,
  setCredit,
  remind,
  villageTotals,
} from "./ledger.js";

describe.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "receipt settlement",
  () => {
    let actor: Account;
    let farmerId: string;
    let otherFarmerId: string;
    const ids: string[] = [];
    const keys: string[] = [];
    beforeAll(async () => {
      const owner = await db.user.findUniqueOrThrow({
        where: { email: "owner@demo.test" },
      });
      actor = {
        id: owner.id,
        email: owner.email,
        name: owner.name,
        role: "OWNER",
      };
      const farmers = await db.farmer.findMany({ take: 2 });
      farmerId = farmers[0].id;
      otherFarmerId = farmers[1].id;
    });
    async function bill(
      status: "ISSUED" | "DRAFT" | "VOID" = "ISSUED",
      farmer = farmerId,
      quantity = "1",
      unitPrice = "100",
    ) {
      const id = randomUUID();
      ids.push(id);
      return db.invoice.create({
        data: {
          id,
          number: "PAY-TEST-" + id,
          issueKey: id,
          farmerId: farmer,
          status,
          invoiceLine_invoice: {
            create: { description: "Receipt test", quantity, unitPrice },
          },
        },
      });
    }
    function input(invoiceId: string, amount = "100") {
      const key = randomUUID();
      keys.push(key);
      return {
        idempotencyKey: key,
        farmerId,
        amount,
        method: "CASH" as const,
        allocations: [{ invoiceId, amount }],
      };
    }
    afterAll(async () => {
      const receipts = await db.payment.findMany({
        where: { idempotencyKey: { in: keys } },
        select: { id: true },
      });
      const paymentIds = receipts.map((p) => p.id);
      await db.auditLog.deleteMany({
        where: { entity: "Payment", entityId: { in: paymentIds } },
      });
      await db.paymentAllocation.deleteMany({
        where: { paymentId: { in: paymentIds } },
      });
      await db.payment.deleteMany({ where: { id: { in: paymentIds } } });
      await db.auditLog.deleteMany({ where: { entityId: { in: ids } } });
      await db.creditArrangement.deleteMany({
        where: { invoiceId: { in: ids } },
      });
      await db.invoiceLine.deleteMany({ where: { invoiceId: { in: ids } } });
      await db.invoice.deleteMany({ where: { id: { in: ids } } });
    });
    it("persists the receipt date and rejects a conflicting retry", async () => {
      const invoice = await bill("ISSUED", farmerId, "1", "3400");
      const payment = {
        ...input(invoice.id, "1000"),
        paidAt: "2025-01-01T10:00:00+05:30",
      };
      const saved = await recordPayment(actor, payment);
      expect(saved.paidAt.toISOString()).toBe("2025-01-01T04:30:00.000Z");
      await expect(
        recordPayment(actor, {
          ...payment,
          paidAt: "2025-01-02T10:00:00+05:30",
        }),
      ).rejects.toMatchObject({ status: 409 });
      const final = input(invoice.id, "2400");
      const settled = await recordPayment(actor, final);
      expect((await recordPayment(actor, final)).id).toBe(settled.id);
      expect((await recordPayment(actor, payment)).id).toBe(saved.id);
    });
    it("reconciles Khata, period and all-time dashboard after partial receipt and retry", async () => {
      const period = { from: "2025-01-01", to: "2025-01-01" };
      const before = await overview(period);
      const old = (await listdashboard(actor))[0].values;
      const b = await bill("ISSUED", farmerId, "1", "3400");
      await db.invoice.update({
        where: { id: b.id },
        data: { issuedAt: new Date("2025-01-01T04:00Z") },
      });
      await db.invoiceLine.create({
        data: {
          invoiceId: b.id,
          description: "Damage beyond deposit",
          quantity: 1,
          unitPrice: "100",
        },
      });
      const first = {
        ...input(b.id, "1000.50"),
        paidAt: "2025-01-01T10:00:00+05:30",
      };
      await recordPayment(actor, first);
      await recordPayment(actor, first);
      const after = await overview(period);
      const current = (await listdashboard(actor))[0].values;
      const statement = await ledger(actor, farmerId);
      expect(statement.bills.find((i) => i.id === b.id)?.outstanding).toBe(
        "2499.50",
      );
      for (const [key, delta] of [
        ["Rental revenue", "3400.00"],
        ["Collected", "1000.50"],
        ["Outstanding", "2499.50"],
      ] as const) {
        expect(
          new Money(after.metrics[key]).minus(before.metrics[key]).toFixed(2),
        ).toBe(delta);
        const label = key === "Rental revenue" ? "Revenue" : key;
        expect(new Money(current[label]).minus(old[label]).toFixed(2)).toBe(
          delta,
        );
      }
    });
    it("posts partial and full receipts, preserves stable retries and audit history", async () => {
      const b = await bill();
      const first = input(b.id, "40.10");
      const receipt = await recordPayment(actor, first);
      expect((await recordPayment(actor, first)).id).toBe(receipt.id);
      expect(
        (await db.invoice.findUniqueOrThrow({ where: { id: b.id } })).status,
      ).toBe("PARTIALLY_PAID");
      await recordPayment(actor, input(b.id, "59.90"));
      expect(
        (await db.invoice.findUniqueOrThrow({ where: { id: b.id } })).status,
      ).toBe("PAID");
      expect(
        await db.auditLog.count({
          where: { entityId: receipt.id, action: "PAYMENT_POSTED" },
        }),
      ).toBe(1);
      await expect(
        recordPayment(actor, { ...first, reference: "changed" }),
      ).rejects.toMatchObject({ status: 409 });
    });
    it("settles multiple invoices with one fully allocated receipt", async () => {
      const a = await bill(),
        b = await bill();
      const payload = input(a.id, "150");
      payload.allocations = [
        { invoiceId: a.id, amount: "100" },
        { invoiceId: b.id, amount: "50" },
      ];
      expect(
        (await recordPayment(actor, payload)).paymentAllocation_payment,
      ).toHaveLength(2);
    });
    it("rounds fractional invoice totals consistently", async () => {
      const b = await bill("ISSUED", farmerId, "0.3333", "1");
      await recordPayment(actor, input(b.id, "0.33"));
      expect(
        (await db.invoice.findUniqueOrThrow({ where: { id: b.id } })).status,
      ).toBe("PAID");
    });
    it("rejects draft, void and another farmer's invoice", async () => {
      for (const b of [
        await bill("DRAFT"),
        await bill("VOID"),
        await bill("ISSUED", otherFarmerId),
      ]) {
        await expect(recordPayment(actor, input(b.id))).rejects.toMatchObject({
          status: 400,
        });
      }
    });
    it("rejects unauthorized writes before database access", async () => {
      await expect(
        recordPayment({ ...actor, role: "FARMER" }, input(randomUUID())),
      ).rejects.toMatchObject({ status: 403 });
    });
    it("prevents concurrent overpayment", async () => {
      const b = await bill();
      const results = await Promise.allSettled([
        recordPayment(actor, input(b.id, "70")),
        recordPayment(actor, input(b.id, "70")),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const posted = await db.paymentAllocation.aggregate({
        where: { invoiceId: b.id },
        _sum: { amount: true },
      });
      expect(posted._sum.amount?.toFixed(2)).toBe("70.00");
    });
    it("returns one receipt for simultaneous identical retries", async () => {
      const b = await bill();
      const payload = input(b.id);
      const [a, c] = await Promise.all([
        recordPayment(actor, payload),
        recordPayment(actor, payload),
      ]);
      expect(a.id).toBe(c.id);
    });
    it("rolls back all allocations if a later invoice is invalid", async () => {
      const b = await bill();
      const payload = input(b.id, "200");
      payload.allocations = [
        { invoiceId: b.id, amount: "100" },
        { invoiceId: randomUUID(), amount: "100" },
      ];
      await expect(recordPayment(actor, payload)).rejects.toMatchObject({
        status: 400,
      });
      expect(
        await db.payment.count({
          where: { idempotencyKey: payload.idempotencyKey },
        }),
      ).toBe(0);
      expect(
        await db.paymentAllocation.count({ where: { invoiceId: b.id } }),
      ).toBe(0);
    });
    it("protects farmer statements and selection from other accounts", async () => {
      const user = await db.user.findUniqueOrThrow({
        where: { email: "farmer1@demo.test" },
      });
      const linked = await db.farmer.findUniqueOrThrow({
        where: { userId: user.id },
      });
      const farmer: Account = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: "FARMER",
      };
      expect((await farmerChoices(farmer, "")).map((c) => c.id)).toEqual([
        linked.id,
      ]);
      expect((await ledger(farmer, linked.id)).farmer.id).toBe(linked.id);
      const foreign = await db.farmer.findFirstOrThrow({
        where: { id: { not: linked.id } },
      });
      await expect(ledger(farmer, foreign.id)).rejects.toMatchObject({
        status: 404,
      });
      await expect(villageTotals(farmer, "")).rejects.toMatchObject({
        status: 403,
      });
    });
    it("updates harvest credit and closes it on full settlement", async () => {
      const b = await bill();
      const dueAt = new Date("2027-01-01T00:00:00Z");
      await setCredit(actor, b.id, dueAt, "After harvest");
      expect(
        (await db.invoice.findUniqueOrThrow({ where: { id: b.id } })).dueAt,
      ).toEqual(dueAt);
      await recordPayment(actor, input(b.id));
      expect(
        (
          await db.creditArrangement.findUniqueOrThrow({
            where: { invoiceId: b.id },
          })
        ).status,
      ).toBe("CLOSED");
      await expect(remind(actor, b.id)).rejects.toMatchObject({ status: 409 });
    });
    it("does not claim delivery for farmers without an in-app account", async () => {
      const unlinked = await db.farmer.findFirstOrThrow({
        where: { userId: null },
      });
      const b = await bill("ISSUED", unlinked.id);
      await expect(remind(actor, b.id)).rejects.toMatchObject({
        code: "NO_PORTAL_ACCOUNT",
      });
    });
    it("reconciles farmer totals to posted receipts", async () => {
      const before = await ledger(actor, farmerId);
      const b = await bill();
      await recordPayment(actor, input(b.id, "25.35"));
      const after = await ledger(actor, farmerId);
      expect(
        Number(after.totals.billed) - Number(before.totals.billed),
      ).toBeCloseTo(100, 2);
      expect(
        Number(after.totals.collected) - Number(before.totals.collected),
      ).toBeCloseTo(25.35, 2);
      expect(
        Number(after.totals.outstanding) - Number(before.totals.outstanding),
      ).toBeCloseTo(74.65, 2);
    });
    it("rejects reused external references", async () => {
      const a = await bill(),
        b = await bill();
      const reference = randomUUID();
      await recordPayment(actor, { ...input(a.id), method: "UPI", reference });
      await expect(
        recordPayment(actor, { ...input(b.id), method: "UPI", reference }),
      ).rejects.toMatchObject({ status: 409 });
    });
  },
);

import { Router } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { authorize } from "../../middleware/auth.js";
import { db } from "../../lib/db.js";
import { ok } from "../../utils/http.js";
import {
  command,
  date,
  note,
  amount,
  ensure,
  audit,
  owner,
} from "../finance/operations.js";
import { Money } from "../finance/invoice-math.js";
export const rentals = Router();
const depositValue = (value: unknown) => amount.parse(String(value ?? 1000));
rentals.get(
  "/tool-rentals/desk",
  authorize("tool-rentals"),
  async (_req, res) => {
    const [tools, farmers, services, history, setting] = await db.$transaction([
      db.tool.findMany(),
      db.farmer.findMany({
        select: { id: true, name: true, village: { select: { name: true } } },
        orderBy: { name: "asc" },
      }),
      db.rentalService.findMany({
        where: { unit: "DAY" },
        select: { id: true, name: true },
      }),
      db.toolRental.findMany({
        include: {
          farmer: { select: { name: true } },
          tool: true,
          toolConditionRecord_rental: true,
          deposit_rental: { include: { refund_deposit: true } },
          damageAssessment_rental: true,
          invoiceLine_rental: {
            include: { invoice: { select: { number: true } } },
          },
        },
        orderBy: { checkedOutAt: "desc" },
      }),
      db.systemSetting.findUnique({ where: { key: "tool.deposit" } }),
    ]);
    ok(res, {
      tools,
      services,
      farmers: farmers.map((f) => ({
        id: f.id,
        name: f.name + " · " + f.village.name,
      })),
      deposit: depositValue(setting?.value),
      history: history.map((r) => ({
        id: r.id,
        name: r.tool.code + " · " + r.farmer.name,
        start: r.checkedOutAt,
        due: r.dueAt,
        returned: r.returnedAt,
        rate: r.dailyRate,
        late: r.lateDailyRate,
        deposit: r.deposit_rental?.amount,
        refund: r.deposit_rental?.refund_deposit?.amount,
        damage: r.damageAssessment_rental.map((a) => a.amount),
        conditions: r.toolConditionRecord_rental.map(
          (c) => c.stage + " · " + c.condition,
        ),
        invoice: r.invoiceLine_rental?.invoice.number,
        status: !r.returnedAt && r.dueAt < new Date() ? "OVERDUE" : r.status,
      })),
    });
  },
);
rentals.post(
  "/tools",
  authorize("tools", true),
  command(
    z.strictObject({
      key: id,
      code: z.string().trim().min(1).max(60).toUpperCase(),
      name: note,
      serviceId: id,
    }),
    async (tx, user, p) => {
      owner(user);
      await tx.rentalService.findFirstOrThrow({
        where: { id: p.serviceId, unit: "DAY" },
      });
      return tx.tool.create({
        data: {
          id: p.key,
          name: p.name,
          code: p.code,
          serviceId: p.serviceId,
          status: "AVAILABLE",
        },
      });
    },
  ),
);
rentals.post(
  "/tools/:id/clear",
  authorize("tools", true),
  (req, _res, next) => {
    req.body = { ...req.body, toolId: id.parse(req.params.id) };
    next();
  },
  command(
    z.strictObject({
      key: id,
      toolId: id,
      notes: note,
    }),
    async (tx, user, p) => {
      owner(user);
      ensure(
        (
          await tx.tool.updateMany({
            where: { id: p.toolId, status: "REPAIR" },
            data: { status: "AVAILABLE" },
          })
        ).count,
        "Tool is not in repair.",
      );
      await audit(tx, user, "Tool", p.toolId, "tools.cleared", {
        notes: p.notes,
      });
      return { toolId: p.toolId, status: "AVAILABLE" };
    },
  ),
);
export const checkout = z
  .strictObject({
    key: id,
    toolId: id,
    farmerId: id,
    checkedOutAt: date,
    dueAt: date,
    dailyRate: amount,
    lateDailyRate: amount,
    deposit: amount,
    condition: note,
  })
  .refine(
    (p) => p.checkedOutAt <= new Date() && p.dueAt > p.checkedOutAt,
    "Check checkout and due dates.",
  );
rentals.post(
  "/tool-rentals",
  authorize("tool-rentals", true),
  command(checkout, async (tx, user, p) => {
    const { key, deposit, condition, ...values } = p;
    const policy = await tx.systemSetting.findUnique({
      where: { key: "tool.deposit" },
    });
    ensure(
      deposit === depositValue(policy?.value),
      "Collect the approved security deposit.",
    );
    ensure(
      (
        await tx.tool.updateMany({
          where: { id: p.toolId, status: "AVAILABLE" },
          data: { status: "RENTED" },
        })
      ).count,
      "Tool is unavailable.",
    );
    await tx.toolRental.create({
      data: {
        ...values,
        id: key,
        status: "ACTIVE",
        deposit_rental: { create: { amount: deposit, status: "HELD" } },
        toolConditionRecord_rental: { create: { stage: "OUT", condition } },
      },
    });
    await audit(tx, user, "ToolRental", key, "tools.checkout", {
      deposit,
      condition,
    });
    return { rentalId: key };
  }),
);
export function charges(
  start: Date,
  due: Date,
  end: Date,
  rate: string,
  late: string,
  held: string,
  damage: string,
) {
  const days = Math.max(1, Math.ceil((+end - +start) / 86400000)),
    overdue = Math.max(0, Math.ceil((+end - +due) / 86400000));
  const difference = new Money(held).minus(damage);
  return {
    days,
    overdue,
    rent: new Money(rate).mul(days).toFixed(2),
    fee: new Money(late).mul(overdue).toFixed(2),
    refund: Money.max(0, difference).toFixed(2),
    extra: Money.max(0, difference.neg()).toFixed(2),
  };
}
rentals.post(
  "/tool-rentals/:id/return",
  authorize("tool-rentals", true),
  (req, _res, next) => {
    req.body = { ...req.body, rentalId: id.parse(req.params.id) };
    next();
  },
  command(
    z.strictObject({
      key: id,
      rentalId: id,
      returnedAt: date,
      condition: note,
      damage: amount,
      assessment: note,
      state: z.enum(["GOOD", "DAMAGED"]),
      refund: amount,
    }),
    async (tx, user, p) => {
      owner(user);
      await tx.$queryRaw`SELECT id FROM "ToolRental" WHERE id=${p.rentalId}::uuid FOR UPDATE`;
      const r = await tx.toolRental.findUniqueOrThrow({
        where: { id: p.rentalId },
        include: { tool: true, deposit_rental: true },
      });
      const held = r.deposit_rental;
      ensure(
        !r.returnedAt &&
          ["ACTIVE", "OVERDUE"].includes(r.status) &&
          held?.status === "HELD",
        "Rental already returned or missing deposit.",
      );
      ensure(
        p.returnedAt >= r.checkedOutAt && p.returnedAt <= new Date(),
        "Invalid return time.",
      );
      ensure(
        p.state === "DAMAGED" || p.damage === "0.00",
        "Mark the tool damaged for deductions.",
      );
      const c = charges(
        r.checkedOutAt,
        r.dueAt,
        p.returnedAt,
        r.dailyRate.toFixed(),
        r.lateDailyRate.toFixed(),
        held.amount.toFixed(),
        p.damage,
      );
      ensure(
        c.refund === p.refund,
        "Confirm the correct refund of ₹" + c.refund,
      );
      await tx.toolRental.update({
        where: { id: r.id },
        data: {
          returnedAt: p.returnedAt,
          status: "SETTLED",
          toolConditionRecord_rental: {
            create: { stage: "RETURN", condition: p.condition },
          },
          damageAssessment_rental: {
            create: { amount: p.damage, reason: p.assessment },
          },
        },
      });
      await tx.deposit.update({
        where: { id: held.id },
        data:
          c.refund === "0.00"
            ? { status: "WITHHELD" }
            : {
                status: "REFUNDED",
                refund_deposit: {
                  create: { amount: c.refund, refundedAt: new Date() },
                },
              },
      });
      ensure(
        (
          await tx.tool.updateMany({
            where: { id: r.toolId, status: "RENTED" },
            data: { status: p.state === "DAMAGED" ? "REPAIR" : "AVAILABLE" },
          })
        ).count,
        "Tool status conflict.",
      );
      const lines = [
        {
          rentalId: r.id,
          description: r.tool.code + " rental",
          quantity: c.days,
          unitPrice: r.dailyRate,
        },
        ...(c.fee !== "0.00"
          ? [
              {
                description: "Tool late fee",
                quantity: c.overdue,
                unitPrice: r.lateDailyRate,
              },
            ]
          : []),
        ...(c.extra !== "0.00"
          ? [
              {
                description: "Damage beyond deposit",
                quantity: 1,
                unitPrice: new Money(c.extra),
              },
            ]
          : []),
      ];
      const invoice = await tx.invoice.create({
        data: {
          farmerId: r.farmerId,
          number: "TOOL-" + r.id,
          issueKey: "rental-" + r.id,
          status: "ISSUED",
          issuedAt: new Date(),
          dueAt: new Date(),
          invoiceLine_invoice: { create: lines },
        },
      });
      await audit(tx, user, "ToolRental", r.id, "tools.settle", {
        ...c,
        invoiceId: invoice.id,
        damage: p.damage,
      });
      return { ...c, invoiceId: invoice.id };
    },
  ),
);

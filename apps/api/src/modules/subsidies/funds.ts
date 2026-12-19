import { Router } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { authorize } from "../../middleware/auth.js";
import { ok } from "../../utils/http.js";
import { db } from "../../lib/db.js";
import { Money } from "../finance/invoice-math.js";
import {
  command,
  owner,
  positive,
  date,
  note,
  audit,
  ensure,
  lock,
} from "../finance/operations.js";
export const funds = Router();
export function expected(purchase: string, percent: string) {
  return new Money(purchase).mul(percent).div(100).toFixed(2);
}
const percent = z
  .string()
  .regex(/^\d{1,3}(\.\d{1,4})?$/)
  .refine((v) => Number(v) > 0 && Number(v) <= 100);
funds.get("/subsidies/desk", authorize("subsidies"), async (_req, res) => {
  const [equipment, claims, history, loans] = await db.$transaction([
    db.equipment.findMany({ select: { id: true, name: true } }),
    db.subsidyClaim.findMany({
      include: { equipment: { select: { name: true } } },
    }),
    db.auditLog.findMany({
      where: { entity: "SubsidyClaim" },
      select: { entityId: true, createdAt: true, action: true, payload: true },
      orderBy: { createdAt: "asc" },
    }),
    db.loan.findMany({
      include: {
        equipment: { select: { name: true } },
        loanInstallment_loan: { orderBy: { dueAt: "asc" } },
      },
    }),
  ]);
  ok(res, {
    equipment,
    claims,
    history,
    loans: loans.map((l) => ({
      ...l,
      outstanding: l.loanInstallment_loan
        .reduce((s, i) => (i.paidAt ? s : s.plus(i.amount)), new Money(0))
        .toFixed(2),
    })),
  });
});
funds.post(
  "/subsidies",
  authorize("subsidies", true),
  command(
    z.strictObject({
      key: id,
      equipmentId: id,
      purchase: positive,
      percentage: percent,
      kind: z.enum(["HARVESTER", "OTHER"]),
      reference: note,
      documents: note,
      appliedAt: date,
    }),
    async (tx, user, p) => {
      owner(user);
      ensure(p.appliedAt <= new Date(), "Check application date.");
      await lock(tx, "claim:" + p.reference);
      ensure(
        !(await tx.auditLog.findFirst({
          where: {
            entity: "SubsidyClaim",
            payload: { path: ["reference"], equals: p.reference },
          },
        })),
        "Duplicate claim reference.",
      );
      const value = expected(p.purchase, p.percentage);
      await tx.subsidyClaim.create({
        data: {
          id: p.key,
          equipmentId: p.equipmentId,
          kind: p.kind,
          status: "SUBMITTED",
          percentage: p.percentage,
          amount: value,
          documentKeys: p.documents
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        },
      });
      await audit(tx, user, "SubsidyClaim", p.key, "SUBMITTED", {
        reference: p.reference,
        purchase: p.purchase,
        appliedAt: p.appliedAt.toISOString(),
        amount: value,
      });
      return { id: p.key };
    },
  ),
);
export const next = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["UNDER_REVIEW", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED"],
  REJECTED: [],
  RECEIVED: [],
} satisfies Record<string, string[]>;
funds.post(
  "/subsidies/status",
  authorize("subsidies", true),
  command(
    z.strictObject({
      key: id,
      claimId: id,
      status: z.enum([
        "SUBMITTED",
        "UNDER_REVIEW",
        "REJECTED",
        "APPROVED",
        "RECEIVED",
      ]),
      amount: positive.optional(),
      notes: note,
    }),
    async (tx, user, p) => {
      owner(user);
      const c = await tx.subsidyClaim.findUniqueOrThrow({
        where: { id: p.claimId },
      });
      const allowed: string[] = next[c.status];
      ensure(allowed.includes(p.status), "Invalid claim transition.");
      ensure(
        ["APPROVED", "RECEIVED"].includes(p.status) === !!p.amount,
        "Enter the actual approved or received amount only for those stages.",
      );
      ensure(
        (
          await tx.subsidyClaim.updateMany({
            where: { id: c.id, status: c.status },
            data: { status: p.status },
          })
        ).count,
        "Claim changed.",
      );
      await audit(tx, user, "SubsidyClaim", c.id, p.status, {
        notes: p.notes,
        amount: p.amount ?? null,
      });
      return { id: c.id };
    },
  ),
);
funds.post(
  "/loans",
  authorize("loans", true),
  command(
    z.strictObject({
      key: id,
      equipmentId: id,
      principal: positive,
      lender: note,
    }),
    async (tx, user, p) => {
      owner(user);
      const { key, ...data } = p;
      await tx.loan.create({ data: { ...data, id: key, status: "ACTIVE" } });
      await audit(tx, user, "Loan", key, "loan.created", data);
      return { id: key };
    },
  ),
);
funds.post(
  "/loans/installment",
  authorize("loans", true),
  command(
    z.strictObject({ key: id, loanId: id, amount: positive, dueAt: date }),
    async (tx, user, p) => {
      owner(user);
      await tx.loan.findFirstOrThrow({
        where: { id: p.loanId, status: "ACTIVE" },
      });
      await tx.loanInstallment.create({
        data: { id: p.key, loanId: p.loanId, amount: p.amount, dueAt: p.dueAt },
      });
      await audit(tx, user, "LoanInstallment", p.key, "emi.scheduled", {
        loanId: p.loanId,
        amount: p.amount,
      });
      return { id: p.key };
    },
  ),
);
funds.post(
  "/loans/pay",
  authorize("loans", true),
  command(
    z.strictObject({ key: id, installmentId: id }),
    async (tx, user, p) => {
      owner(user);
      ensure(
        (
          await tx.loanInstallment.updateMany({
            where: { id: p.installmentId, paidAt: null },
            data: { paidAt: new Date() },
          })
        ).count,
        "Select an unpaid installment.",
      );
      await audit(tx, user, "LoanInstallment", p.installmentId, "emi.paid");
      return { id: p.installmentId };
    },
  ),
);

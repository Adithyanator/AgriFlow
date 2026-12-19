import { issueInvoice } from "./issue.js";
import {
  farmerChoices,
  ledger,
  setCredit,
  remind,
  villageTotals,
} from "./ledger.js";
import { id } from "@agriflow/shared";
import { z } from "zod";
import { ok } from "../../utils/http.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import {
  summary,
  cancel,
  invoices,
  payments,
  khata,
  deposits,
  createPayment,
} from "./finance.controller.js";

export const router = Router();
router.get("/khata/villages", authorize("khata", true), async (req, res) => {
  const query = z
    .strictObject({ q: z.string().trim().max(100).default("") })
    .parse(req.query);
  ok(res, await villageTotals(res.locals.account, query.q));
});
router.post(
  "/invoices/:id/remind",
  authorize("khata", true),
  async (req, res) => {
    z.strictObject({}).parse(req.body);
    ok(res, await remind(res.locals.account, id.parse(req.params.id)));
  },
);
router.get("/khata/farmers", authorize("khata"), async (req, res) => {
  const query = z
    .strictObject({ q: z.string().trim().max(100).default("") })
    .parse(req.query);
  ok(res, await farmerChoices(res.locals.account, query.q));
});
router.get("/khata/farmers/:id", authorize("khata"), async (req, res) => {
  z.strictObject({}).parse(req.query);
  ok(res, await ledger(res.locals.account, id.parse(req.params.id)));
});
router.post(
  "/invoices/:id/credit",
  authorize("khata", true),
  async (req, res) => {
    const input = z
      .strictObject({
        dueAt: z.iso.datetime({ offset: true }),
        notes: z.string().trim().min(1).max(500),
      })
      .parse(req.body);
    ok(
      res,
      await setCredit(
        res.locals.account,
        id.parse(req.params.id),
        new Date(input.dueAt),
        input.notes,
      ),
    );
  },
);
router.post(
  "/invoices/:id/issue",
  authorize("invoices", true),
  async (req, res) => {
    z.strictObject({}).parse(req.body);
    ok(res, await issueInvoice(res.locals.account, id.parse(req.params.id)));
  },
);
router.get("/invoices/summary", authorize("invoices"), summary);
router.post("/invoices/:id/void", authorize("invoices", true), cancel);
router.use(resource("invoices", invoices));
router.post("/payments", authorize("payments", true), createPayment);
router.use(resource("payments", payments));
router.use(resource("khata", khata));
router.use(resource("deposits", deposits));

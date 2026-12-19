import { issueInvoice } from "./issue.js";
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
} from "./finance.controller.js";

export const router = Router();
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
router.use(resource("payments", payments));
router.use(resource("khata", khata));
router.use(resource("deposits", deposits));

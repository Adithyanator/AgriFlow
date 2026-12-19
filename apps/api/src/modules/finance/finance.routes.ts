import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { invoices, payments, khata, deposits } from "./finance.controller.js";

export const router = Router();
router.use(resource("invoices", invoices));
router.use(resource("payments", payments));
router.use(resource("khata", khata));
router.use(resource("deposits", deposits));

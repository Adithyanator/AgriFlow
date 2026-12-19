import { wages } from "./wages.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { payroll } from "./payroll.controller.js";

export const router = Router();
router.use(wages);
router.use(resource("payroll", payroll));

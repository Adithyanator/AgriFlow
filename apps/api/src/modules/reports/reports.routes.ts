import { analytics } from "./analytics.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { reports } from "./reports.controller.js";

export const router = Router();
router.use(analytics);
router.use(resource("reports", reports));

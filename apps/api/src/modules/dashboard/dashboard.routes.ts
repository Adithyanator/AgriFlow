import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { dashboard } from "./dashboard.controller.js";

export const router = Router();
router.use(resource("dashboard", dashboard));

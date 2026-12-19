import { rentals } from "./rentals.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { tools, toolrentals } from "./tools.controller.js";

export const router = Router();
router.use(rentals);
router.use(resource("tools", tools));
router.use(resource("tool-rentals", toolrentals));

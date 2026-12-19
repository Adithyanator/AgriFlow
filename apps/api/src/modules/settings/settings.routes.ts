import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { settings } from "./settings.controller.js";

export const router = Router();
router.use(resource("settings", settings));

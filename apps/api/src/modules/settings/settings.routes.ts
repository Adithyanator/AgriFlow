import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import { settings, listDetailed, save } from "./settings.controller.js";

export const router = Router();
router.get("/settings/all", authorize("settings"), listDetailed);
router.use(resource("settings", settings, [save]));

import { repairs } from "./repairs.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { maintenance } from "./maintenance.controller.js";

export const router = Router();
router.use(repairs);
router.use(resource("maintenance", maintenance));

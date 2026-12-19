import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { maintenance } from "./maintenance.controller.js";

export const router = Router();
router.use(resource("maintenance", maintenance));

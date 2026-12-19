import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { breakdowns } from "./breakdowns.controller.js";

export const router = Router();
router.use(resource("breakdowns", breakdowns));

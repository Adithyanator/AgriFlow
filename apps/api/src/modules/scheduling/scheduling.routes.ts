import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { schedule, operators } from "./scheduling.controller.js";

export const router = Router();
router.use(resource("schedule", schedule));
router.use(resource("operators", operators));

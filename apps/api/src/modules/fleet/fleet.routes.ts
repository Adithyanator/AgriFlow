import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { equipment } from "./fleet.controller.js";

export const router = Router();
router.use(resource("equipment", equipment));

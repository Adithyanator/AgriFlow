import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { farmers, villages } from "./farmers.controller.js";

export const router = Router();
router.use(resource("farmers", farmers));
router.use(resource("villages", villages));

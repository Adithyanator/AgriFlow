import { funds } from "./funds.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { subsidies, loans } from "./subsidies.controller.js";

export const router = Router();
router.use(funds);
router.use(resource("subsidies", subsidies));
router.use(resource("loans", loans));

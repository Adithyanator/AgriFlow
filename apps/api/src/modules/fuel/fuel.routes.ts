import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { fuel } from "./fuel.controller.js";

export const router = Router();
router.use(resource("fuel", fuel));

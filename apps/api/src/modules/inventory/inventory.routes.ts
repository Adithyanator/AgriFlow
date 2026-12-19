import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { inventory } from "./inventory.controller.js";

export const router = Router();
router.use(resource("inventory", inventory));

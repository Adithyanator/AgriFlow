import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { groups } from "./groups.controller.js";

export const router = Router();
router.use(resource("groups", groups));

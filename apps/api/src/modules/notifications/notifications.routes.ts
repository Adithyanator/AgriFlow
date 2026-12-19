import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { notifications } from "./notifications.controller.js";

export const router = Router();
router.use(resource("notifications", notifications));

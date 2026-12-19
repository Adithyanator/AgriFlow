import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { fields } from "./fields.controller.js";

export const router = Router();
router.use(resource("fields", fields));

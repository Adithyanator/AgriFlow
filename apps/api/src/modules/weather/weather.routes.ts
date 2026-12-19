import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { weather, create } from "./weather.controller.js";

export const router = Router();
router.use(resource("weather", weather, [create]));

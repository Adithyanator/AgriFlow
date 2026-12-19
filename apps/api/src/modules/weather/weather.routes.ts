import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import {
  weather,
  create,
  overview,
  saveRule,
  reschedule,
} from "./weather.controller.js";

export const router = Router();
router.get("/weather/overview", authorize("weather"), overview);
router.post("/weather/rules", authorize("weather", true), saveRule);
router.post("/weather/reschedule", authorize("weather", true), reschedule);
router.use(resource("weather", weather, [create]));

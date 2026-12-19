import { authorize } from "../../middleware/auth.js";
import { ok } from "../../utils/http.js";
import { period, overview } from "./overview.js";
import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { dashboard } from "./dashboard.controller.js";

export const router = Router();
router.get("/dashboard/overview", authorize("dashboard"), async (req, res) =>
  ok(res, await overview(period.parse(req.query))),
);
router.use(resource("dashboard", dashboard));

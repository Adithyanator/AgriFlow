import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import { fuel } from "./fuel.controller.js";
import { fuelInput } from "./fuel.validation.js";
import { recordFuel } from "./fuel.service.js";
export const router = Router();
router.use(
  resource("fuel", fuel, [
    async (req, res) =>
      ok(
        res,
        await recordFuel(fuelInput.parse(req.body), res.locals.account),
        {},
        201,
      ),
  ]),
);

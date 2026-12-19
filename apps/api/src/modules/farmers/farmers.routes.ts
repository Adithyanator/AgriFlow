import { Router } from "express";
import { id } from "@agriflow/shared";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import { ok } from "../../utils/http.js";
import { farmers, villages } from "./farmers.controller.js";
import { farmerInput } from "./farmers.validation.js";
import { saveFarmer, findByPhone, farmerProfile } from "./farmers.service.js";
export const router = Router();
router.get("/farmers/lookup", authorize("farmers"), async (req, res) =>
  ok(res, await findByPhone(String(req.query.phone ?? ""))),
);
router.get("/farmers/:id/profile", authorize("farmers"), async (req, res) =>
  ok(res, await farmerProfile(id.parse(req.params.id))),
);
router.post(
  "/farmers/:id/update",
  authorize("farmers", true),
  async (req, res) =>
    ok(
      res,
      await saveFarmer(
        farmerInput.parse(req.body),
        res.locals.account.id,
        id.parse(req.params.id),
      ),
    ),
);
router.use(
  resource("farmers", farmers, [
    async (req, res) =>
      ok(
        res,
        await saveFarmer(farmerInput.parse(req.body), res.locals.account.id),
        {},
        201,
      ),
  ]),
);
router.use(resource("villages", villages));

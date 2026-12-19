import { Router } from "express";
import { id } from "@agriflow/shared";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import { ok } from "../../utils/http.js";
import { fields } from "./fields.controller.js";
import { fieldInput, conversionInput } from "./fields.validation.js";
import { convertLand, fieldOptions, saveField } from "./fields.service.js";
export const router = Router();
router.get("/fields/options", authorize("fields", true), async (_req, res) =>
  ok(res, await fieldOptions()),
);
router.post("/fields/convert", authorize("fields", true), async (req, res) =>
  ok(res, await convertLand(conversionInput.parse(req.body))),
);
router.post("/fields/:id/update", authorize("fields", true), async (req, res) =>
  ok(
    res,
    await saveField(
      fieldInput.parse(req.body),
      res.locals.account.id,
      id.parse(req.params.id),
    ),
  ),
);
router.use(
  resource("fields", fields, [
    async (req, res) =>
      ok(
        res,
        await saveField(fieldInput.parse(req.body), res.locals.account.id),
        {},
        201,
      ),
  ]),
);

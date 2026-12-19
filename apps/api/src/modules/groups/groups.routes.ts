import { Router } from "express";
import { id } from "@agriflow/shared";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import { ok } from "../../utils/http.js";
import { groups } from "./groups.controller.js";
import { groupInput, rateInput } from "./groups.validation.js";
import { saveGroup, addRate } from "./groups.service.js";
import { db } from "../../lib/db.js";
import { missing } from "../farmers/operations.js";
export const router = Router();
router.get("/groups/:id/details", authorize("groups"), async (req, res) => {
  const group = await db.farmerGroup.findUnique({
    where: { id: id.parse(req.params.id) },
    include: {
      farmerGroupMember_group: { include: { farmer: true } },
      groupRate_group: {
        include: { service: true },
        orderBy: { validFrom: "desc" },
      },
    },
  });
  if (!group) missing("Group not found.");
  ok(res, group);
});
router.post("/groups/:id/rates", authorize("groups", true), async (req, res) =>
  ok(
    res,
    await addRate(
      id.parse(req.params.id),
      rateInput.parse(req.body),
      res.locals.account.id,
    ),
    {},
    201,
  ),
);
router.post("/groups/:id/update", authorize("groups", true), async (req, res) =>
  ok(
    res,
    await saveGroup(
      groupInput.parse(req.body),
      res.locals.account.id,
      id.parse(req.params.id),
    ),
  ),
);
router.use(
  resource("groups", groups, [
    async (req, res) =>
      ok(
        res,
        await saveGroup(groupInput.parse(req.body), res.locals.account.id),
        {},
        201,
      ),
  ]),
);

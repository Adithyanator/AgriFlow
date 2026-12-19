import { Router } from "express";
import { authorize } from "../../middleware/auth.js";
import { pending } from "../../utils/http.js";
import * as fleet from "./fleet.controller.js";

export const router = Router();
const read = authorize("equipment");
const write = authorize("equipment", true);
router.get("/equipment", read, fleet.list);
router.get("/equipment/summary", read, fleet.summary);
router.get(
  "/equipment/availability",
  read,
  authorize("schedule"),
  fleet.availability,
);
router.get("/equipment/types", read, fleet.catalog);
router.post("/equipment/types", write, fleet.createType);
router.get("/equipment/:id", read, fleet.get);
router.post("/equipment", write, fleet.create);
router.patch("/equipment/:id", write, fleet.edit);
router.post("/equipment/:id/status", write, fleet.status);
router.post("/equipment/:id/retire", write, fleet.retire);
router.post("/equipment/:id/meter-readings", write, fleet.meter);
router.all(
  ["/equipment", "/equipment/:id", "/equipment/:id/:action"],
  write,
  pending,
);

import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import {
  schedule,
  operators,
  board,
  recommend,
  confirm,
  reject,
  setAvailability,
  operatorUnavailable,
  reassign,
  breakdownDisruption,
  jobCompleted,
  disruptions,
} from "./scheduling.controller.js";

export const router = Router();
router.get("/schedule/board", authorize("schedule"), board);
router.get("/schedule/disruptions", authorize("schedule"), disruptions);
router.post("/schedule/recommend", authorize("schedule", true), recommend);
router.post("/schedule/reject", authorize("schedule", true), reject);
router.post(
  "/schedule/allocations/:id/reassign",
  authorize("schedule", true),
  reassign,
);
router.post(
  "/schedule/events/breakdown",
  authorize("schedule", true),
  breakdownDisruption,
);
router.post(
  "/schedule/events/operator-unavailable",
  authorize("schedule", true),
  operatorUnavailable,
);
router.post(
  "/schedule/events/job-completed",
  authorize("schedule", true),
  jobCompleted,
);
router.post("/operators/availability", authorize("operators", true), setAvailability);

router.use(resource("schedule", schedule, [confirm]));
router.use(resource("operators", operators, [setAvailability]));

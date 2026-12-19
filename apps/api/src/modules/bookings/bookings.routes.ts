import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import {
  bookings,
  queue,
  options,
  bookingDetail,
  create,
  createGroup,
  update,
  approve,
  cancel,
  reschedule,
  addNote,
  queueDashboard,
  overridePriority,
  recalculate,
} from "./bookings.controller.js";

export const router = Router();
// Specific booking subroutes before generic :id
router.get("/bookings/options", authorize("bookings", true), options);
router.post("/bookings/group", authorize("bookings", true), createGroup);
router.get("/bookings/:id/details", authorize("bookings"), bookingDetail);
router.patch("/bookings/:id", authorize("bookings", true), update);
router.post("/bookings/:id/approve", authorize("bookings", true), approve);
router.post("/bookings/:id/cancel", authorize("bookings", true), cancel);
router.post(
  "/bookings/:id/reschedule",
  authorize("bookings", true),
  reschedule,
);
router.post("/bookings/:id/notes", authorize("bookings", true), addNote);

// AgriQueue rich routes
router.get("/queue/dashboard", authorize("queue"), queueDashboard);
router.post("/queue/recalculate", authorize("queue", true), recalculate);
router.post(
  "/queue/:id/override",
  authorize("queue", true),
  overridePriority,
);

router.use(resource("bookings", bookings, [create]));
router.use(resource("queue", queue));

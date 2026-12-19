import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import {
  notifications,
  detail,
  markRead,
  markAllRead,
} from "./notifications.controller.js";

export const router = Router();
router.get("/notifications/feed", authorize("notifications"), detail);
router.post(
  "/notifications/read-all",
  authorize("notifications", true),
  markAllRead,
);
router.post(
  "/notifications/:id/read",
  authorize("notifications", true),
  markRead,
);
router.use(resource("notifications", notifications));

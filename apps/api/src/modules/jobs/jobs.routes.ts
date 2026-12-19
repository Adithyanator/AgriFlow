import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { upload } from "../../lib/uploads.js";
import { authorize } from "../../middleware/auth.js";
import { jobs, photo } from "./jobs.controller.js";

export const router = Router();
router.post(
  "/jobs/:id/photos",
  authorize("jobs", true),
  upload.single("photo"),
  photo,
);
router.use(resource("jobs", jobs));

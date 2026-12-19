import { Router } from "express";
import { id } from "@agriflow/shared";
import { resource } from "../../lib/resources.js";
import { upload } from "../../lib/uploads.js";
import { authorize } from "../../middleware/auth.js";
import { ok } from "../../utils/http.js";
import { db } from "../../lib/db.js";
import { jobs, photo } from "./jobs.controller.js";
import { execute, getJob, proof } from "./execution.js";
import { privateFile } from "./media.js";
import { reportBreakdown } from "./breakdown.js";
import { missing } from "../farmers/operations.js";
export const router = Router();
router.post("/jobs/:id/breakdown", authorize("jobs", true), async (req, res) =>
  ok(
    res,
    await reportBreakdown(
      id.parse(req.params.id),
      res.locals.account,
      req.body,
    ),
  ),
);
router.get("/jobs/:id/proof", authorize("jobs"), async (req, res) =>
  ok(res, await proof(id.parse(req.params.id), res.locals.account)),
);
router.post(
  "/jobs/:id/photos",
  authorize("jobs", true),
  upload.single("photo"),
  photo,
);
router.get("/jobs/:id/photos/:photoId", authorize("jobs"), async (req, res) => {
  const job = await getJob(db, id.parse(req.params.id), res.locals.account);
  const photo = job.jobPhoto_job.find(
    (p) => p.id === id.parse(req.params.photoId),
  );
  if (!photo) missing("Photo not found.");
  const bytes = await privateFile(photo.storageKey);
  res
    .set("Cache-Control", "private, no-store")
    .set("X-Content-Type-Options", "nosniff")
    .type(bytes[0] === 0x89 ? "image/png" : "image/jpeg")
    .send(bytes);
});
for (const action of [
  "start",
  "pause",
  "resume",
  "finish",
  "confirm",
  "dispute",
  "resolve",
  "approve-downtime",
  "downtime",
  "complete",
] as const)
  router.post(
    "/jobs/:id/" + action,
    authorize("jobs", true),
    async (req, res) =>
      ok(
        res,
        await execute(
          id.parse(req.params.id),
          res.locals.account,
          action,
          req.body,
        ),
      ),
  );
router.use(resource("jobs", jobs));

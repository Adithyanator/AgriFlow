import { Router } from "express";
import { id } from "@agriflow/shared";
import { resource } from "../../lib/resources.js";
import { requests, create } from "./requests.controller.js";
import { upload } from "../../lib/uploads.js";
import { authorize } from "../../middleware/auth.js";
import { db } from "../../lib/db.js";
import { ok } from "../../utils/http.js";
import { privateFile } from "../jobs/media.js";
import { missing } from "../farmers/operations.js";
import {
  convert,
  requestDetail,
  update,
  updateRequest,
  intakePorts,
} from "./intake.js";
import { requestCollection } from "./collection.js";
export const router = Router();
router.get("/requests", authorize("requests"), requestCollection);
router.get("/requests/summary", authorize("requests"), async (_req, res) => {
  const [pending, missed, callbacks, converted] = await Promise.all([
    db.enquiry.count({ where: { status: "PENDING" } }),
    db.enquiry.count({ where: { source: "MISSED_CALL", status: "PENDING" } }),
    db.enquiry.count({ where: { callbackRequired: true, status: "PENDING" } }),
    db.enquiry.count({ where: { booking_enquiry: { isNot: null } } }),
  ]);
  ok(res, { pending, missed, callbacks, converted });
});
router.get("/requests/options", authorize("requests"), async (_req, res) =>
  ok(res, {
    farmers: await db.farmer.findMany({
      select: { id: true, name: true, phone: true },
    }),
    fields: await db.field.findMany({
      select: { id: true, farmerId: true, name: true },
    }),
    services: await db.rentalService.findMany({
      select: { id: true, name: true },
    }),
    groups: await db.farmerGroup.findMany({ select: { id: true, name: true } }),
    villages: await db.village.findMany({ select: { id: true, name: true } }),
    conversionAvailable: Boolean(intakePorts.booking),
  }),
);
router.get("/requests/:id/details", authorize("requests"), async (req, res) =>
  ok(res, await requestDetail(id.parse(req.params.id))),
);
router.post(
  "/requests/:id/update",
  authorize("requests", true),
  async (req, res) =>
    ok(
      res,
      await update(
        id.parse(req.params.id),
        updateRequest.parse(req.body),
        res.locals.account,
      ),
    ),
);
router.post(
  "/requests/:id/convert",
  authorize("requests", true),
  async (req, res) =>
    ok(
      res,
      await convert(id.parse(req.params.id), req.body, res.locals.account),
    ),
);
router.get(
  "/requests/:id/attachments/:attachmentId",
  authorize("requests"),
  async (req, res) => {
    const file = await db.enquiryAttachment.findFirst({
      where: {
        id: id.parse(req.params.attachmentId),
        enquiryId: id.parse(req.params.id),
      },
    });
    if (!file) missing("Attachment not found.");
    res
      .set("Cache-Control", "private, no-store")
      .set("X-Content-Type-Options", "nosniff")
      .type(file.mimeType)
      .send(await privateFile(file.storageKey));
  },
);
router.use(resource("requests", requests, [upload.single("audio"), create]));

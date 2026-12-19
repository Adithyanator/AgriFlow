import { controller } from "../../lib/resources.js";
import { listSchema } from "./jobs.validation.js";
import * as service from "./jobs.service.js";

export const jobs = controller(service.listjobs, (v) => listSchema.parse(v));

import { id } from "@agriflow/shared";
import type { RequestHandler } from "express";
import { ok, HttpError } from "../../utils/http.js";
export const photo: RequestHandler = async (req, res) => {
  if (!req.file)
    throw new HttpError(400, "VALIDATION_ERROR", "A field photo is required.");
  ok(
    res,
    await service.savePhoto(
      id.parse(req.params.id),
      res.locals.account,
      req.file,
    ),
    {},
    201,
  );
};

import { controller } from "../../lib/resources.js";
import { listSchema } from "./requests.validation.js";
import * as service from "./requests.service.js";
import type { RequestHandler } from "express";
import { ok } from "../../utils/http.js";
import { capture } from "./requests.service.js";
import { enquirySchema } from "./requests.validation.js";
export const create: RequestHandler = async (req, res) =>
  ok(
    res,
    await capture(
      enquirySchema.parse(req.body),
      res.locals.account.id,
      req.file,
    ),
    {},
    201,
  );
export const requests = controller(service.listrequests, (v) =>
  listSchema.parse(v),
);

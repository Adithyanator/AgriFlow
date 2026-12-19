import { controller } from "../../lib/resources.js";
import { listSchema } from "./weather.validation.js";
import * as service from "./weather.service.js";
import type { RequestHandler } from "express";
import { ok } from "../../utils/http.js";
import { record } from "./weather.service.js";
import { rainfallSchema } from "./weather.validation.js";
export const create: RequestHandler = async (req, res) =>
  ok(
    res,
    await record(rainfallSchema.parse(req.body), res.locals.account.id),
    {},
    201,
  );
export const weather = controller(service.listweather, (v) =>
  listSchema.parse(v),
);

import type { RequestHandler } from "express";
import { controller } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import {
  listSchema,
  rainfallSchema,
  weatherRuleSchema,
  weatherRescheduleSchema,
} from "./weather.validation.js";
import * as service from "./weather.service.js";

export const create: RequestHandler = async (req, res) =>
  ok(
    res,
    await service.record(rainfallSchema.parse(req.body), res.locals.account.id),
    {},
    201,
  );

export const overview: RequestHandler = async (_req, res) =>
  ok(res, await service.getWeatherOverview());

export const saveRule: RequestHandler = async (req, res) =>
  ok(
    res,
    await service.upsertWeatherRule(
      weatherRuleSchema.parse(req.body),
      res.locals.account,
    ),
  );

export const reschedule: RequestHandler = async (req, res) =>
  ok(
    res,
    await service.rescheduleRainAffected(
      weatherRescheduleSchema.parse(req.body),
      res.locals.account,
    ),
  );

export const weather = controller(service.listweather, (v) =>
  listSchema.parse(v),
);

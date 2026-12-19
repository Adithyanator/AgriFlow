import type { RequestHandler } from "express";
import { controller } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import { listSchema, updateSettingSchema } from "./settings.validation.js";
import * as service from "./settings.service.js";

export const settings = controller(service.listsettings, (v) =>
  listSchema.parse(v),
);

export const listDetailed: RequestHandler = async (_req, res) => {
  ok(res, await service.listSettingsDetailed());
};

export const save: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.upsertSetting(
      updateSettingSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

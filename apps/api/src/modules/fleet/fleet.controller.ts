import type { RequestHandler } from "express";
import { id } from "@agriflow/shared";
import { z } from "zod";
import { ok } from "../../utils/http.js";
import { db } from "../../lib/db.js";
import * as v from "./fleet.validation.js";
import * as service from "./fleet.service.js";
import { checkAvailability } from "./fleet.availability.js";

const assetId = id.toLowerCase();
const empty = z.strictObject({});
export const list: RequestHandler = async (req, res) => {
  const result = await service.list(
    res.locals.account,
    v.fleetQuery.parse(req.query),
  );
  ok(res, result.data, result.meta);
};
export const summary: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(res, await service.summary());
};
export const catalog: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(res, await service.catalog(res.locals.account));
};
export const get: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(res, await service.get(assetId.parse(req.params.id), res.locals.account));
};
export const availability: RequestHandler = async (req, res) => {
  ok(
    res,
    await db.$transaction((tx) => checkAvailability(tx, req.query), {
      isolationLevel: "RepeatableRead",
    }),
  );
};
export const createType: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await service.createType(v.newType.parse(req.body), res.locals.account),
    {},
    201,
  );
};
export const create: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await service.create(v.createInput.parse(req.body), res.locals.account),
    {},
    201,
  );
};
export const edit: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await service.edit(
      assetId.parse(req.params.id),
      v.editInput.parse(req.body),
      res.locals.account,
    ),
  );
};
export const retire: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await service.changeStatus(
      assetId.parse(req.params.id),
      { ...v.retireInput.parse(req.body), status: "RETIRED" },
      res.locals.account,
    ),
  );
};
export const status: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await service.changeStatus(
      assetId.parse(req.params.id),
      v.statusInput.parse(req.body),
      res.locals.account,
    ),
  );
};
export const meter: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await service.updateMeter(
      assetId.parse(req.params.id),
      v.meterInput.parse(req.body),
      res.locals.account,
    ),
  );
};

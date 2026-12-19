import type { RequestHandler } from "express";
import { id } from "@agriflow/shared";
import { controller } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import {
  listSchema,
  createUserSchema,
  updateUserSchema,
} from "./users.validation.js";
import * as service from "./users.service.js";

export const users = controller(service.listusers, (v) => listSchema.parse(v));

export const listDetailed: RequestHandler = async (_req, res) => {
  ok(res, await service.listUsersDetailed());
};

export const create: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.createUser(
      createUserSchema.parse(req.body),
      res.locals.account,
    ),
    {},
    201,
  );
};

export const update: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.updateUser(
      id.parse(req.params.id),
      updateUserSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

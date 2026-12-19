import type { RequestHandler } from "express";
import { id } from "@agriflow/shared";
import { controller } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import { listSchema } from "./notifications.validation.js";
import * as service from "./notifications.service.js";

export const notifications = controller(service.listnotifications, (v) =>
  listSchema.parse(v),
);

export const detail: RequestHandler = async (_req, res) => {
  ok(res, await service.listMyNotifications(res.locals.account));
};

export const markRead: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.markNotificationRead(
      id.parse(req.params.id),
      res.locals.account,
    ),
  );
};

export const markAllRead: RequestHandler = async (_req, res) => {
  ok(res, await service.markAllNotificationsRead(res.locals.account));
};

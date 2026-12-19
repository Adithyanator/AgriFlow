import type { RequestHandler } from "express";
import { ok, HttpError } from "../../utils/http.js";
import { accountId } from "./farmer-portal.validation.js";
import { profile } from "./farmer-portal.service.js";
export const self: RequestHandler = async (_req, res) => {
  if (res.locals.account.role !== "FARMER")
    throw new HttpError(403, "FORBIDDEN", "Farmer account required.");
  const result = await profile(accountId.parse(res.locals.account.id));
  if (!result) throw new HttpError(404, "NOT_FOUND", "No linked farmer.");
  ok(res, result);
};

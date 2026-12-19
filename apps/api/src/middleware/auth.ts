import type { RequestHandler } from "express";
import { can, type Account, type Resource } from "@agriflow/shared";
import { authenticate } from "../modules/auth/auth.service.js";
import { HttpError } from "../utils/http.js";
declare module "express-serve-static-core" {
  interface Locals {
    account: Account;
    sessionId: string;
  }
}
export const requireAuth: RequestHandler = async (req, res, next) => {
  const { id, user } = await authenticate(req.cookies?.agriflow);
  res.locals.account = user;
  res.locals.sessionId = id;
  next();
};
export function authorize(resource: Resource, write = false): RequestHandler {
  return (_req, res, next) => {
    if (!can(res.locals.account.role, resource, write))
      throw new HttpError(403, "FORBIDDEN", "Access denied.");
    next();
  };
}

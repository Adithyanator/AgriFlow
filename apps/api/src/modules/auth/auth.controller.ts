import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { ok } from "../../utils/http.js";
import { loginSchema } from "./auth.validation.js";
import { login, revoke, ttl } from "./auth.service.js";
const cookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  path: "/api/v1",
};
export const signIn: RequestHandler = async (req, res) => {
  const { token, account } = await login(loginSchema.parse(req.body));
  res.cookie("agriflow", token, { ...cookie, maxAge: ttl * 1000 });
  ok(res, account);
};
export const me: RequestHandler = (_req, res) => ok(res, res.locals.account);
export const signOut: RequestHandler = async (_req, res) => {
  await revoke(res.locals.sessionId);
  res.clearCookie("agriflow", cookie);
  ok(res, null);
};

import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../../middleware/auth.js";
import { fail } from "../../utils/http.js";
import { me, signIn, signOut } from "./auth.controller.js";
export const router = Router();
router.post(
  "/auth/login",
  rateLimit({
    windowMs: 900000,
    limit: 25,
    skipSuccessfulRequests: true,
    handler: (_req, res) =>
      fail(res, 429, "RATE_LIMIT", "Too many attempts. Try again later."),
  }),
  signIn,
);
router.get("/auth/me", requireAuth, me);
router.post("/auth/logout", requireAuth, signOut);

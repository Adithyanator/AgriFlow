import express, { Router } from "express";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { db } from "./lib/db.js";
import { requireAuth } from "./middleware/auth.js";
import { ok, fail, errors } from "./utils/http.js";
import { router as auth } from "./modules/auth/auth.routes.js";
import { router as users } from "./modules/users/users.routes.js";
import { router as bookings } from "./modules/bookings/bookings.routes.js";
import { router as scheduling } from "./modules/scheduling/scheduling.routes.js";
import { router as weather } from "./modules/weather/weather.routes.js";
import { router as notifications } from "./modules/notifications/notifications.routes.js";
import { router as settings } from "./modules/settings/settings.routes.js";
import { router as requests } from "./modules/requests/requests.routes.js";
import { router as farmers } from "./modules/farmers/farmers.routes.js";
import { router as fields } from "./modules/fields/fields.routes.js";
import { router as groups } from "./modules/groups/groups.routes.js";
import { router as jobs } from "./modules/jobs/jobs.routes.js";
import { router as fuel } from "./modules/fuel/fuel.routes.js";
import { router as farmerportal } from "./modules/farmer-portal/farmer-portal.routes.js";
import { router as dashboard } from "./modules/dashboard/dashboard.routes.js";
import { router as fleet } from "./modules/fleet/fleet.routes.js";
import { router as maintenance } from "./modules/maintenance/maintenance.routes.js";
import { router as breakdowns } from "./modules/breakdowns/breakdowns.routes.js";
import { router as inventory } from "./modules/inventory/inventory.routes.js";
import { router as tools } from "./modules/tools/tools.routes.js";
import { router as finance } from "./modules/finance/finance.routes.js";
import { router as payroll } from "./modules/payroll/payroll.routes.js";
import { router as subsidies } from "./modules/subsidies/subsidies.routes.js";
import { router as reports } from "./modules/reports/reports.routes.js";
export const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  next();
});
app.use((req, res, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    ((req.headers.origin && req.headers.origin !== env.WEB_ORIGIN) ||
      req.headers["sec-fetch-site"] === "cross-site")
  )
    return fail(res, 403, "ORIGIN_DENIED", "Untrusted request origin.");
  next();
});
app.use(express.json({ limit: "100kb" }), cookieParser());
const api = Router();
api.get("/health", async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
    ok(res, { status: "ok", database: "connected" });
  } catch {
    fail(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable.");
  }
});
api.use(auth);
api.get("/auth", requireAuth, (_req, res) => ok(res, res.locals.account));
api.use(requireAuth);
api.use(
  users,
  bookings,
  scheduling,
  weather,
  notifications,
  settings,
  requests,
  farmers,
  fields,
  groups,
  jobs,
  fuel,
  farmerportal,
  dashboard,
  fleet,
  maintenance,
  breakdowns,
  inventory,
  tools,
  finance,
  payroll,
  subsidies,
  reports,
);
app.use("/api/v1", api);
app.use((_req, res) => fail(res, 404, "NOT_FOUND", "Endpoint not found."));
app.use(errors);

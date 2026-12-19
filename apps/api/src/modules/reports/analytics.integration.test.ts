import { it, expect } from "vitest";
import { app } from "../../app.js";
import request from "supertest";
it.skipIf(process.env.RUN_DB_TESTS !== "true")(
  "restricts reports and reconciles dashboard machine totals",
  async () => {
    const a = request.agent(app),
      f = request.agent(app);
    for (const [agent, alias] of [
      [a, "owner"],
      [f, "farmer1"],
    ] as const)
      await agent
        .post("/api/v1/auth/login")
        .send({
          email: alias + "@demo.test",
          password: process.env.DEMO_PASSWORD,
        })
        .expect(200);
    const get = (p: string) =>
      "/api/v1/" + p + "?from=2026-07-01&to=2026-07-31";
    const d = (await a.get(get("dashboard/overview")).expect(200)).body.data;
    for (const mode of ["machines", "villages", "utilization"]) {
      const path = get("reports/" + mode);
      await f.get(path).expect(403);
      const r = (await a.get(path).expect(200)).body.data.rows;
      expect(r.length).toBeGreaterThan(0);
      if (mode === "machines")
        expect(r[0].values["Contribution ₹"]).toBe(d.rows[0].contribution);
    }
  },
);

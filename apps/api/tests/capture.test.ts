import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import request from "supertest";
import { db } from "../src/lib/db.js";
import { env } from "../src/config/env.js";
import { app } from "../src/app.js";

const base = "/api/v1";
async function signIn(user: string) {
  const client = request.agent(app);
  await client
    .post(base + "/auth/login")
    .send({ email: user + "@demo.test", password: process.env.DEMO_PASSWORD })
    .expect(200);
  return client;
}

afterAll(async () => {
  await db.$disconnect();
});

describe.skipIf(process.env.RUN_DB_TESTS !== "true")("manual capture", () => {
  it("saves one reading and rejects the same village and time", async () => {
    const client = await signIn("dispatcher1");
    const village = await db.village.findFirstOrThrow();
    const data = {
      villageId: village.id,
      measuredAt: new Date().toISOString(),
      millimeters: "100.00",
    };
    const result = await client
      .post(base + "/weather")
      .send(data)
      .expect(201);
    try {
      await client
        .post(base + "/weather")
        .send(data)
        .expect(409);
    } finally {
      await db.rainfallRecord.delete({ where: { id: result.body.data.id } });
    }
  });

  it("persists manual enquiries and generates a Hindi acknowledgement", async () => {
    const client = await signIn("dispatcher1");
    const name = "Test " + randomUUID();
    const result = await client
      .post(base + "/requests")
      .field("source", "MISSED_CALL")
      .field("phone", "0000000000")
      .field("contactName", name)
      .expect(201);
    try {
      expect(result.body.data.message).toContain("नमस्ते " + name);
      const record = await db.enquiry.findUniqueOrThrow({
        where: { id: result.body.data.id },
      });
      expect(record.status).toBe("PENDING");
    } finally {
      await db.enquiry.delete({ where: { id: result.body.data.id } });
    }
  });

  it("accepts an assigned job photo and rejects foreign jobs and invalid file content", async () => {
    const client = await signIn("operator1");
    const job = await db.job.findFirstOrThrow({
      where: {
        status: "ASSIGNED",
        allocation: { operator: { user: { email: "operator1@demo.test" } } },
      },
    });
    const url = base + "/jobs/" + job.id + "/photos";
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2USsAAAAASUVORK5CYII=",
      "base64",
    );
    const stranger = await signIn("operator2");
    await stranger.post(url).attach("photo", png, "field.png").expect(404);
    await client
      .post(url)
      .attach("photo", Buffer.from("invalid"), "field.png")
      .expect(415);
    const result = await client
      .post(url)
      .attach("photo", png, "field.png")
      .expect(201);
    const saved = await db.jobPhoto.delete({
      where: { id: result.body.data.id },
    });
    await unlink(join(env.UPLOAD_DIR, saved.storageKey));
    expect(saved.jobId).toBe(job.id);
  });
});

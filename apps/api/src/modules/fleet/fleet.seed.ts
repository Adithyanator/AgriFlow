// Fictional Dharti Agri Rentals development data. Run after npm run db:seed from the repository root.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { readProfiles, saveProfile } from "./fleet.profile.js";

const demoTypes = [
  {
    name: "Tractor",
    code: "TR",
    quantity: 8,
    offset: 100,
    interval: 250,
    spec: "45 HP diesel · 540 rpm PTO",
  },
  {
    name: "Seed Drill",
    code: "SD",
    quantity: 5,
    offset: 108,
    interval: 250,
    spec: "Metered drilling unit · nine rows · 20 cm spacing",
  },
  {
    name: "Combine Harvester",
    code: "CH",
    quantity: 2,
    offset: 113,
    interval: 300,
    spec: "Self-propelled · 4.2 m header",
  },
  {
    name: "Straw Reaper",
    code: "SR",
    quantity: 2,
    offset: 115,
    interval: 250,
    spec: "Metered reaping unit · 2.1 m cutting width",
  },
  {
    name: "Rotavator",
    code: "RT",
    quantity: 3,
    offset: 117,
    interval: null,
    spec: "Three-point hitch · 1.8 m working width",
  },
];
async function supplement() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.ALLOW_DEMO_SEED !== "true" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !/^\/agriflow(?:_fleet_test_\d+)?$/.test(url.pathname)
  ) {
    throw new Error(
      "Only an opted-in local agriflow development database may be seeded.",
    );
  }
  const db = new PrismaClient();
  try {
    const result = await db.$transaction(
      async (tx) => {
        const marker = await tx.systemSetting.findUnique({
          where: { key: "demo.seed.v1" },
        });
        if (marker?.value !== true)
          throw new Error(
            "Missing development seed marker. Run the shared development seed first.",
          );
        const profiles = await readProfiles(tx);
        const assets = await tx.equipment.findMany({
          include: { type: true },
        });
        const registrations = new Map(
          assets.map((a) => [a.registration.toUpperCase(), a]),
        );
        let created = 0;
        for (const t of demoTypes) {
          for (let i = 0; i < t.quantity; i++) {
            const asset = registrations.get("DEMO-MP-" + (t.offset + i));
            if (!asset || asset.type.name !== t.name)
              throw new Error(
                "Expected base demo asset missing. Inspect the shared seed before proceeding.",
              );
            if (profiles.has(asset.id)) continue;
            const code = t.code + "-" + String(i + 1).padStart(3, "0");
            if (registrations.has(code))
              throw new Error("Demo code already in use: " + code);
            const interval = asset.isAttachment ? null : t.interval;
            await saveProfile(
              tx,
              asset.id,
              code,
              {
                specifications: "Fictional demo · " + t.spec,
                rate: null,
                intervalHours: interval?.toString() ?? null,
                lastServiceHours: interval
                  ? asset.engineHours.gte(interval)
                    ? String(interval)
                    : "0"
                  : null,
              },
              false,
            );
            created++;
          }
        }
        return created;
      },
      { isolationLevel: "Serializable" },
    );
    console.log("Fictional development fleet profiles added:", result);
  } finally {
    await db.$disconnect();
  }
}
await supplement();

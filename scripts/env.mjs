import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const template = readFileSync(".env.example", "utf8");
writeFileSync(
  ".env",
  template
    .replace("JWT_SECRET=", "JWT_SECRET=" + randomBytes(48).toString("hex"))
    .replace("DEMO_PASSWORD=", "DEMO_PASSWORD=AgriFlow-Demo24!")
    .replace("ALLOW_DEMO_SEED=false", "ALLOW_DEMO_SEED=true"),
  { flag: "wx" },
);
console.log(
  "Created .env for local development. Check DATABASE_URL before seeding.",
);

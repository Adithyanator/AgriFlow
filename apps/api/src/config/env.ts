import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";
config({
  path: resolve(
    process.cwd(),
    process.cwd().endsWith("api") ? "../../.env" : ".env",
  ),
  quiet: true,
});
const schema = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  JWT_SECRET: z.string().min(32),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  WEB_ORIGIN: z.url().default("http://localhost:5173"),
  UPLOAD_DIR: z.string().default("uploads"),
  APP_TIMEZONE: z.literal("Asia/Kolkata").default("Asia/Kolkata"),
});
export const env = schema.parse(process.env);

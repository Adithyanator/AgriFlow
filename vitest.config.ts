import "dotenv/config";
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: [
      "apps/**/src/**/*.test.ts",
      "apps/api/tests/*.test.ts",
      "packages/shared/src/**/*.test.ts",
    ],
    env: {
      JWT_SECRET: "test-only".repeat(6),
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://localhost/unused",
      NODE_ENV: "test",
      UPLOAD_DIR: "apps/api/uploads",
    },
  },
});

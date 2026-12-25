import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  resolve: { alias: { "@": `${import.meta.dirname}/src` } },
  test: {
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          exclude: ["tests/db/company.test.ts"],
          // These files share one database, so they take turns.
          fileParallelism: false,
        },
      },
      {
        extends: true,
        // Has a database of its own, so it can run beside the others.
        test: { name: "company", include: ["tests/db/company.test.ts"] },
      },
    ],
  },
});

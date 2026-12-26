import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  resolve: { alias: { "@": `${import.meta.dirname}/src` } },
  test: {
    env: { BETTER_AUTH_SECRET: "only-for-the-tests-on-this-computer-0" },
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
          exclude: ["company", "email", "apply", "admin", "notify"].map(
            (name) => `tests/db/${name}.test.ts`,
          ),
          // These files share one database, so they take turns.
          fileParallelism: false,
        },
      },
      {
        extends: true,
        // Has a database of its own, so it can run beside the others.
        test: { name: "company", include: ["tests/db/company.test.ts"] },
      },
      {
        extends: true,
        test: { name: "email", include: ["tests/db/email.test.ts"] },
      },
      {
        extends: true,
        test: { name: "apply", include: ["tests/db/apply.test.ts"] },
      },
      {
        extends: true,
        test: { name: "admin", include: ["tests/db/admin.test.ts"] },
      },
      {
        extends: true,
        test: { name: "notify", include: ["tests/db/notify.test.ts"] },
      },
    ],
  },
});

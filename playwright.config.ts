import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { admins } from "./tests/admins";
import { databaseUrl, FILES, MAIL } from "./tests/databases";

if (existsSync(".env")) process.loadEnvFile(".env");

const port = 5691;
// Leave this unset to use the browser from "npx playwright install chromium".
const launchOptions = { executablePath: process.env.TEST_BROWSER_PATH };

const desktop = devices["Desktop Chrome"];
const phone = devices["Pixel 7"];

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions,
    screenshot: "only-on-failure",
  },
  // The company tests publish jobs, and the browsing tests count them. So the
  // browsing tests go first.
  projects: [
    { name: "desktop", testMatch: "browse.spec.ts", use: desktop },
    { name: "phone", testMatch: "browse.spec.ts", use: phone },
    {
      name: "company desktop",
      testMatch: /(company|account|apply|review|admin|notify)\.spec\.ts/,
      dependencies: ["desktop", "phone"],
      use: desktop,
    },
    {
      name: "company phone",
      testMatch: /(company|account|apply|review|admin|notify)\.spec\.ts/,
      dependencies: ["desktop", "phone"],
      use: phone,
    },
  ],
  // The finished build, not the development server. Run "npm run build" first.
  webServer: {
    command: "node .next/standalone/server.js",
    url: `http://127.0.0.1:${port}/healthz`,
    env: {
      DATABASE_URL: databaseUrl("plainrole_e2e"),
      HOSTNAME: "127.0.0.1",
      COMPANY_AREA: "on",
      ALERTS: "on",
      MAIL_FOLDER: MAIL,
      APPLICATIONS: "on",
      OUTSIDE_JOBS: "off",
      ADMINS: admins.map(({ setting }) => setting).join(","),
      FILES_FOLDER: FILES,
      SCANNER: "stand-in",
      SITE_URL: `http://127.0.0.1:${port}`,
      BETTER_AUTH_SECRET: "only-for-the-browser-tests-on-this-computer",
      PORT: String(port),
    },
    reuseExistingServer: false,
  },
});

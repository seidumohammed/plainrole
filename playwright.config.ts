import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { databaseUrl } from "./tests/databases";

if (existsSync(".env")) process.loadEnvFile(".env");

const port = 5691;
// Leave this unset to use the browser from "npx playwright install chromium".
const launchOptions = { executablePath: process.env.TEST_BROWSER_PATH };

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
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  // The finished build, not the development server. Run "npm run build" first.
  webServer: {
    command: "node .next/standalone/server.js",
    url: `http://127.0.0.1:${port}/healthz`,
    env: {
      DATABASE_URL: databaseUrl("plainrole_e2e"),
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
    },
    reuseExistingServer: false,
  },
});

import { defineConfig, devices } from "@playwright/test";

/**
 * Full-stack suite: the real storefront (VITE_USE_MOCKS=false) against the real Identity + Commerce
 * services and SQL Server. Prerequisites (from the repository root):
 *   scripts/dev-up.sh                     start SQL Server, Commerce and Identity
 *   node scripts/seed-demo-catalog.mjs    load the demo catalog and accounts
 * Run: npm run test:live
 */
export default defineConfig({
  testDir: "tests/live",
  fullyParallel: true,
  retries: 0,
  workers: 4,
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: "http://localhost:5173", trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Port 5173 is the origin the backends allow by default (LITTLENEST_CORS_ALLOWED_ORIGINS).
    command: "npx vite --port 5173 --strictPort",
    url: "http://localhost:5173",
    env: { VITE_USE_MOCKS: "false" },
    reuseExistingServer: true,
    timeout: 60_000,
  },
});

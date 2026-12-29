import { defineConfig, devices } from "@playwright/test"

const url = "http://localhost:3123"

/** Runs against the production build: `npm run build` first. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  timeout: 45_000,
  use: { baseURL: url, actionTimeout: 5_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: { command: "npx next start -p 3123", url, reuseExistingServer: false },
})

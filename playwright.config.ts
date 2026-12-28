import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:3105";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL: url, channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "mobile", use: { ...devices["Pixel 5"], channel: "chrome" } },
  ],
  // Tests mock /api/chat, so the server needs no API key or Redis. It serves the last build.
  webServer: { command: "npx next start -p 3105", url },
});

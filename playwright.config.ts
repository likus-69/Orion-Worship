import { defineConfig, devices } from "@playwright/test";

// Playwright smoke-test config.
//
// Run with:  bun run test:e2e
//
// Playwright auto-starts the dev server (`bun run dev`) and waits for it to
// be ready before running tests. If you already have a dev server running,
// it reuses that one instead (handy during local development).
//
// The server is pinned to 127.0.0.1 so "localhost" resolving to IPv6 can't
// stop the tests from connecting.
//
// The dev server binds port 8080 (configured via @lovable.dev/vite-tanstack-config).
// If your dev server binds a different port, update `webServer.command`,
// `webServer.url` and `use.baseURL` to match.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8080",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "bun run dev --host 127.0.0.1",
    url: "http://127.0.0.1:8080",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

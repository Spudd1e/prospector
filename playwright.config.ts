import { defineConfig, devices } from "@playwright/test";

// The suite runs against its own server and database, never the dev ones.
const PORT = 3100;
const DB_PATH = "e2e/.tmp/e2e.sqlite";

export default defineConfig({
  testDir: "./e2e",
  // *.e2e.ts rather than *.spec.ts so `bun test` doesn't pick these up.
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Playwright's default is half the CPUs, which is one worker on a 2-vCPU runner; use them all.
  workers: process.env.CI ? "100%" : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Fresh server and database on every run; never reuse a leftover server.
    command: `mkdir -p e2e/.tmp && rm -f ${DB_PATH} ${DB_PATH}-journal ${DB_PATH}-wal ${DB_PATH}-shm && bun src/server/index.ts`,
    // IPv6 loopback: under WSL mirrored networking, connecting to a closed
    // 127.0.0.1 port hangs (~2 min) instead of being refused, which stalls
    // Playwright's "is the port already in use?" check before startup.
    url: `http://[::1]:${PORT}/api/shafts`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), DB_PATH, DB_DRIVER: "sqlite" },
  },
});

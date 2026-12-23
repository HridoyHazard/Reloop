import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.E2E_PORT) || 8799;
const dataFile = path.join(rootDir, 'server', 'data', 'e2e-bookings.json');

export default defineConfig({
  testDir: './src/e2e',
  outputDir: './test-results',
  // Every spec shares one JSON booking store, so run serially to keep
  // availability checks deterministic (a parallel worker can take a slot
  // between another worker's availability fetch and its confirmation).
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: 'msedge',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'edge',
      use: { ...devices['Desktop Edge'] },
    },
  ],
  webServer: {
    command: `${process.env.E2E_SKIP_BUILD ? '' : 'npm run build && '}node scripts/e2e-server.mjs`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PORT: String(port),
      RELOOP_DATA_FILE: dataFile,
    },
  },
});

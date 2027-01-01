import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.E2E_PORT) || 8799;
const dataFile = path.join(rootDir, 'server', 'data', 'e2e-bookings.json');
const uploadDir = path.join(rootDir, 'server', 'uploads', 'e2e');
// Microsoft Edge is preinstalled on Windows/macOS dev machines, but Linux CI
// runners do not ship it, so CI uses Playwright's bundled Chromium instead.
const useCiChromium = Boolean(process.env.CI);
export const E2E_ADMIN_EMAIL = 'admin@reloop.test';
export const E2E_ADMIN_PASSWORD = 'reloop-e2e-admin-password';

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
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    useCiChromium
      ? {
          name: 'chromium',
          use: { ...devices['Desktop Chrome'], channel: 'chromium' },
        }
      : {
          name: 'edge',
          use: { ...devices['Desktop Edge'], channel: 'msedge' },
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
      UPLOAD_DIR: uploadDir,
      PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
      SECURE_COOKIES: 'false',
      ADMIN_EMAIL: E2E_ADMIN_EMAIL,
      ADMIN_PASSWORD: E2E_ADMIN_PASSWORD,
      STRIPE_SECRET_KEY: '',
      STRIPE_WEBHOOK_SECRET: '',
    },
  },
});

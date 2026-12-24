import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  BASE_URL,
  createListingViaApi,
  createTradeInViaApi,
  loginViaApi,
  registerViaApi,
} from './helpers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const screenshotsDir = path.resolve(__dirname, '../../docs/screenshots');

// Documentation screenshots are refreshed on demand so routine E2E runs do not
// rewrite committed files. Run with CAPTURE_SCREENSHOTS=1 npm run test:e2e.
test.describe('Documentation screenshots', () => {
  test.skip(
    !process.env.CAPTURE_SCREENSHOTS,
    'Set CAPTURE_SCREENSHOTS=1 to refresh docs/screenshots',
  );

  test('capture exchange, marketplace and dashboard screenshots', async ({ browser }) => {
    test.setTimeout(120_000);

    const userContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1440, height: 900 },
    });
    const account = await registerViaApi(userContext, {
      displayName: 'Ada Student',
      email: 'screenshots@ucl.ac.uk',
    });
    const listing = await createListingViaApi(userContext, {
      title: 'iPhone 13 OLED screen — genuine pull',
    });
    await createTradeInViaApi(userContext, account);

    const page = await userContext.newPage();

    await page.goto('/exchange');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotsDir, 'exchange-landing-1440.png'), fullPage: true });

    await page.goto('/market');
    await expect(page.getByRole('link', { name: listing.title })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotsDir, 'market-browse-1440.png'), fullPage: true });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/market');
    await expect(page.getByRole('link', { name: listing.title })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotsDir, 'market-browse-375.png'), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/market/${listing.id}`);
    await expect(page.getByRole('heading', { level: 1, name: listing.title })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotsDir, 'listing-detail-1440.png'), fullPage: true });

    await page.goto('/exchange/new?part=iphone-13-oled-display');
    await expect(page.getByLabel('Replacement exchange part')).toHaveValue(
      'iphone-13-oled-display',
      { timeout: 10_000 },
    );
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotsDir, 'exchange-form-1440.png'), fullPage: true });

    await page.goto('/account');
    await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(screenshotsDir, 'account-dashboard-1440.png'), fullPage: true });

    const adminContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1440, height: 900 },
    });
    await loginViaApi(adminContext, ADMIN_EMAIL, ADMIN_PASSWORD);
    const adminPage = await adminContext.newPage();
    await adminPage.goto('/admin');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Admin console' })).toBeVisible();
    await adminPage.waitForLoadState('networkidle');
    await adminPage.screenshot({ path: path.join(screenshotsDir, 'admin-console-1440.png'), fullPage: true });

    await userContext.close();
    await adminContext.close();
  });
});

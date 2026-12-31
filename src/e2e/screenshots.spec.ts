import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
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

  test('capture README gallery screenshots', async ({ browser }) => {
    test.setTimeout(180_000);
    const readmeDir = path.join(screenshotsDir, 'readme');
    mkdirSync(readmeDir, { recursive: true });

    const capture = (page: Page, name: string) =>
      page.screenshot({
        path: path.join(readmeDir, name),
        type: 'jpeg',
        quality: 85,
        fullPage: false,
      });

    const userContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1440, height: 900 },
    });
    const account = await registerViaApi(userContext, {
      displayName: 'Ada Student',
      email: 'readme-shots@ucl.ac.uk',
    });
    const listing = await createListingViaApi(userContext, {
      title: 'iPhone 13 OLED screen — genuine pull',
    });
    const userPage = await userContext.newPage();

    await userPage.goto('/');
    await expect(userPage.getByRole('heading', { level: 1 })).toBeVisible();
    await userPage.waitForLoadState('networkidle');
    await capture(userPage, 'home-1440.jpg');

    await userPage.goto('/services');
    await expect(userPage.getByRole('heading', { level: 1 })).toBeVisible();
    await userPage.waitForLoadState('networkidle');
    await capture(userPage, 'services-1440.jpg');

    await userPage.goto('/book?repair=phone-battery&student=1');
    await expect(userPage.getByRole('heading', { level: 1 })).toBeVisible();
    await userPage.waitForLoadState('networkidle');
    await capture(userPage, 'book-1440.jpg');

    await userPage.goto('/exchange');
    await expect(userPage.getByRole('heading', { level: 1 })).toBeVisible();
    await userPage.waitForLoadState('networkidle');
    await capture(userPage, 'exchange-1440.jpg');

    // Capture the marketplace before the trade-in creates an unread alert.
    await userPage.goto('/market');
    await expect(userPage.getByRole('link', { name: listing.title })).toBeVisible();
    await userPage.waitForLoadState('networkidle');
    await capture(userPage, 'market-1440.jpg');

    const buyerContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1440, height: 900 },
    });
    await registerViaApi(buyerContext, {
      displayName: 'Sam Buyer',
      email: 'readme-buyer@ucl.ac.uk',
    });
    const buyerPage = await buyerContext.newPage();
    await buyerPage.goto(`/market/${listing.id}`);
    await expect(buyerPage.getByRole('heading', { level: 1, name: listing.title })).toBeVisible();
    await buyerPage.waitForLoadState('networkidle');
    await capture(buyerPage, 'listing-1440.jpg');
    await buyerContext.close();

    await createTradeInViaApi(userContext, account);
    await userPage.goto('/account');
    await expect(userPage.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
    await userPage.waitForLoadState('networkidle');
    await capture(userPage, 'account-1440.jpg');

    const adminContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1440, height: 900 },
    });
    await loginViaApi(adminContext, ADMIN_EMAIL, ADMIN_PASSWORD);
    const adminPage = await adminContext.newPage();
    await adminPage.goto('/admin');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Admin console' })).toBeVisible();
    await adminPage.waitForLoadState('networkidle');
    await capture(adminPage, 'admin-1440.jpg');
    await adminContext.close();

    const mobileContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 375, height: 667 },
    });
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto('/');
    await expect(mobilePage.getByRole('heading', { level: 1 })).toBeVisible();
    await mobilePage.waitForLoadState('networkidle');
    await capture(mobilePage, 'home-375.jpg');

    await mobilePage.goto('/book?repair=phone-battery&student=1');
    await expect(mobilePage.getByRole('heading', { level: 1 })).toBeVisible();
    await mobilePage.waitForLoadState('networkidle');
    await capture(mobilePage, 'book-375.jpg');

    await mobilePage.goto('/market');
    const mobileListing = mobilePage.getByRole('link', { name: listing.title });
    await expect(mobileListing).toBeVisible();
    await mobilePage.waitForLoadState('networkidle');
    await mobileListing.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await capture(mobilePage, 'market-375.jpg');
    await mobileContext.close();

    await userContext.close();
  });
});

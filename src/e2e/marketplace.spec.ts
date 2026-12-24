import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  BASE_URL,
  FIXTURE_PHOTO,
  createListingViaApi,
  loginViaApi,
  loginViaUi,
  registerViaApi,
  registerViaUi,
  uniqueEmail,
} from './helpers';

async function publishListingViaUi(page: Page, title: string) {
  await page.goto('/market/new');
  await expect(page.getByRole('heading', { name: 'What are you selling?' })).toBeVisible();
  await page.getByLabel('Listing title').fill(title);
  await page.getByLabel('Part category').selectOption('phone');
  await page.getByLabel('Brand').fill('Apple');
  await page.getByLabel('Model').fill('iPhone 13');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(
    page.getByRole('heading', { name: 'Add real photos of the actual part' }),
  ).toBeVisible();
  await expect(page.getByText(/Your listing photos are public\./i)).toBeVisible();
  await page.getByLabel(/Add photos/i).setInputFiles(FIXTURE_PHOTO);
  await expect(page.getByText('1 of 6 photos added')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Condition, price and defects' })).toBeVisible();
  await page.getByLabel('Condition').selectOption('good');
  await page.getByLabel('Price (£)').fill('85');
  await page.getByLabel('Description').fill('Genuine pull from a working phone, tested before removal.');
  await page.getByLabel('Disclosed defects or wear').fill('Light scratch on the top edge.');
  await page.getByLabel(/Compatibility/i).fill('iPhone 13');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Review and publish' })).toBeVisible();
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await page.waitForURL(/\/market\/[0-9a-f-]{36}$/i);
  const listingId = new URL(page.url()).pathname.split('/').pop() as string;
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(
    page.getByText(`Listing "${title}" is live on the used parts marketplace.`),
  ).toBeVisible();
  return { listingId };
}

test.describe('Marketplace journeys', () => {
  test('register → publish a real-photo listing → admin verifies → buyer buys → confirms receipt → both dashboards show the order', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const title = `E2E iPhone 13 OLED screen ${Date.now()}`;
    const sellerEmail = uniqueEmail('seller');
    const buyerEmail = uniqueEmail('buyer');

    const sellerContext = await browser.newContext({ baseURL: BASE_URL });
    const sellerPage = await sellerContext.newPage();
    await registerViaUi(sellerPage, { displayName: 'Sam Seller', email: sellerEmail });
    await expect(sellerPage.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();

    const { listingId } = await publishListingViaUi(sellerPage, title);

    // The uploaded original is served byte-identical to the fixture photo.
    const photo = sellerPage.getByAltText(`${title} photo 1`);
    await expect(photo).toBeVisible();
    await expect
      .poll(async () => photo.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0))
      .toBe(true);
    const photoSrc = await photo.getAttribute('src');
    expect(photoSrc).toMatch(/^\/api\/images\//);
    const imageResponse = await sellerPage.request.get(`${BASE_URL}${photoSrc}`);
    expect(imageResponse.ok()).toBe(true);
    const fixtureHash = createHash('sha256').update(readFileSync(FIXTURE_PHOTO)).digest('hex');
    const servedHash = createHash('sha256')
      .update(Buffer.from(await imageResponse.body()))
      .digest('hex');
    expect(servedHash).toBe(fixtureHash);

    // Signed-out visitors can browse the marketplace freely.
    const visitorContext = await browser.newContext({ baseURL: BASE_URL });
    const visitorPage = await visitorContext.newPage();
    await visitorPage.goto('/market');
    await expect(visitorPage.getByRole('link', { name: title })).toBeVisible();
    await expect(visitorPage.getByRole('link', { name: 'List a part' }).first()).toBeVisible();

    // Admin verifies the listing appears in moderation.
    const adminContext = await browser.newContext({ baseURL: BASE_URL });
    const adminPage = await adminContext.newPage();
    await loginViaUi(adminPage, ADMIN_EMAIL, ADMIN_PASSWORD);
    await adminPage.goto('/admin/listings');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Listing moderation' })).toBeVisible();
    await expect(adminPage.locator('tr', { hasText: title })).toBeVisible();

    // Second user registers as a buyer and buys with collection (recorded payment).
    const buyerContext = await browser.newContext({ baseURL: BASE_URL });
    const buyerPage = await buyerContext.newPage();
    await registerViaUi(buyerPage, { displayName: 'Alex Buyer', email: buyerEmail });
    await buyerPage.goto(`/market/${listingId}`);
    await expect(buyerPage.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await buyerPage.getByRole('button', { name: 'Buy for £85' }).click();
    await expect(
      buyerPage.getByText('Pay on collection — an admin will mark this paid.'),
    ).toBeVisible();
    const panelText = await buyerPage.locator('.buy-panel').innerText();
    const orderReference = panelText.match(/OR-[A-F0-9]{8}/)?.[0];
    expect(orderReference, 'order reference should be shown in the recorded payment panel').toBeTruthy();

    await buyerPage.getByRole('link', { name: 'Go to your purchases dashboard' }).click();
    await expect(buyerPage).toHaveURL(/\/account\/purchases/);
    await expect(buyerPage.getByRole('heading', { level: 1, name: 'My purchases' })).toBeVisible();
    const purchaseCard = buyerPage.locator('article.dash__panel', {
      hasText: orderReference as string,
    });
    await expect(purchaseCard).toBeVisible();
    await expect(purchaseCard).toContainText(title);
    await expect(purchaseCard).toContainText('Pending payment');

    // Admin records the payment in recorded mode.
    await adminPage.goto('/admin/orders');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Orders' })).toBeVisible();
    const orderRow = adminPage.locator('tr', { hasText: orderReference as string });
    await expect(orderRow).toBeVisible();
    await orderRow.getByRole('button', { name: 'Mark as paid' }).click();
    const payDialog = adminPage.getByRole('dialog', {
      name: `Mark order ${orderReference} as paid?`,
    });
    await payDialog.getByLabel(/Payment note/i).fill('Cash on collection');
    await payDialog.getByRole('button', { name: 'Mark as paid' }).click();
    await expect(
      adminPage.getByText(
        `Payment recorded for order ${orderReference}. The buyer and seller have been notified.`,
      ),
    ).toBeVisible();

    // Buyer sees the order as paid, confirms receipt and completes the order.
    await buyerPage.goto('/account/purchases');
    await expect(purchaseCard).toContainText('Paid');
    await purchaseCard.getByRole('button', { name: 'Confirm receipt' }).click();
    const receiptDialog = buyerPage.getByRole('dialog', {
      name: `Confirm you received "${title}"?`,
    });
    await receiptDialog.getByRole('button', { name: 'Confirm receipt' }).click();
    await expect(
      buyerPage.getByText(
        `Receipt confirmed for order ${orderReference}. The seller's payout has been released.`,
      ),
    ).toBeVisible();
    await expect(purchaseCard).toContainText('Completed');

    // Both dashboards show the completed order; the seller sees the released payout.
    await sellerPage.goto('/account/sales');
    await expect(sellerPage.getByRole('heading', { level: 1, name: 'My sales' })).toBeVisible();
    const saleCard = sellerPage.locator('article.dash__panel', {
      hasText: orderReference as string,
    });
    await expect(saleCard).toBeVisible();
    await expect(saleCard).toContainText(title);
    await expect(saleCard).toContainText('Completed');
    await expect(saleCard).toContainText('Released');

    await Promise.all([
      sellerContext.close(),
      buyerContext.close(),
      adminContext.close(),
      visitorContext.close(),
    ]);
  });

  test('report a listing → admin removes it with a reason → public page 404s and the seller sees why', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const title = `Reported E2E listing ${Date.now()}`;
    const details = 'The photo is not the actual part being sold.';

    const sellerContext = await browser.newContext({ baseURL: BASE_URL });
    await registerViaApi(sellerContext, { displayName: 'Sam Seller' });
    const listing = await createListingViaApi(sellerContext, { title });

    const buyerContext = await browser.newContext({ baseURL: BASE_URL });
    await registerViaApi(buyerContext, { displayName: 'Alex Buyer' });
    const buyerPage = await buyerContext.newPage();
    await buyerPage.goto(`/market/${listing.id}`);
    await buyerPage.getByRole('button', { name: 'Report this listing' }).click();
    await buyerPage.getByLabel('Reason for reporting').selectOption('misleading');
    await buyerPage.getByLabel('What is wrong with this listing?').fill(details);
    await buyerPage.getByRole('button', { name: 'Submit report' }).click();
    await expect(
      buyerPage.getByText('Thanks — our moderators will review this report.'),
    ).toBeVisible();

    const adminContext = await browser.newContext({ baseURL: BASE_URL });
    await loginViaApi(adminContext, ADMIN_EMAIL, ADMIN_PASSWORD);
    const adminPage = await adminContext.newPage();
    await adminPage.goto('/admin/reports');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
    const reportCard = adminPage
      .locator('article.dash__panel', { hasText: title })
      .first();
    await expect(reportCard).toBeVisible();
    await expect(reportCard).toContainText(details);
    await reportCard.getByLabel('Resolution note').fill('Misleading photos');
    await reportCard
      .getByLabel('Also remove the reported listing from the marketplace')
      .check();
    await reportCard.getByRole('button', { name: 'Mark actioned' }).click();
    await expect(adminPage.getByText(/resolved as actioned/)).toBeVisible();
    await expect(adminPage.getByText(details)).toHaveCount(0);

    // The removed listing vanishes from browse and its public page is a 404 state.
    const visitorContext = await browser.newContext({ baseURL: BASE_URL });
    const visitorPage = await visitorContext.newPage();
    await visitorPage.goto(`/market/${listing.id}`);
    await expect(visitorPage.getByText("We couldn't find that listing")).toBeVisible();
    await visitorPage.goto('/market');
    await visitorPage.waitForLoadState('networkidle');
    await expect(visitorPage.getByText(title)).toHaveCount(0);

    // The seller sees the removed status and reason in the dashboard and notifications.
    const sellerPage = await sellerContext.newPage();
    await sellerPage.goto('/account/listings');
    await expect(sellerPage.getByText(title)).toBeVisible();
    await expect(sellerPage.getByText('Removed: Misleading photos')).toBeVisible();
    await sellerPage.goto('/account/notifications');
    await expect(sellerPage.getByText('Your listing was removed')).toBeVisible();
    await expect(
      sellerPage.getByText(
        `We removed "${title}" from the marketplace: Misleading photos`,
      ),
    ).toBeVisible();

    await Promise.all([
      sellerContext.close(),
      buyerContext.close(),
      adminContext.close(),
      visitorContext.close(),
    ]);
  });
});

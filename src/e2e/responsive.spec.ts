import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  createListingViaApi,
  createTradeInViaApi,
  loginViaApi,
  registerViaApi,
} from './helpers';

const VIEWPORTS = [
  { name: 'compact', width: 320, height: 568 },
  { name: 'mobile', width: 375, height: 667 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'tablet-landscape', width: 820, height: 1180 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'laptop-wide', width: 1280, height: 800 },
  { name: 'desktop', width: 1440, height: 900 },
];

const PUBLIC_ROUTES = [
  '/',
  '/services',
  '/how-it-works',
  '/impact',
  '/help',
  '/book?repair=phone-battery&student=1',
  '/manage',
  '/booking/RL-MISSING1',
  '/does-not-exist',
  '/exchange',
  '/exchange/parts',
  '/exchange/parts/iphone-13-oled-display',
  '/market',
  '/market/missing-listing',
  '/login',
  '/register',
];

async function assertRouteLayout(page: Page, route: string, width: number) {
  await page.goto(route);
  await page.waitForLoadState('networkidle');

  const metrics = await page.evaluate(() => {
    const root = document.documentElement;
    const offenders = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') {
          return false;
        }
        // Ignore anything inside a clipping ancestor (decorative loops, tickers).
        let ancestor = element.parentElement;
        while (ancestor && ancestor !== document.body) {
          const ancestorStyle = getComputedStyle(ancestor);
          if (/(hidden|clip|auto|scroll)/.test(ancestorStyle.overflowX)) return false;
          ancestor = ancestor.parentElement;
        }
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.right > window.innerWidth + 1;
      })
      .slice(0, 5)
      .map((element) => `${element.tagName.toLowerCase()}.${String(element.className).split(' ')[0]}`);

    return {
      scrollWidth: Math.max(root.scrollWidth, document.body.scrollWidth),
      innerWidth: window.innerWidth,
      offenders,
    };
  });

  expect(
    metrics.scrollWidth,
    `${route} overflows at ${width}px (offenders: ${metrics.offenders.join(', ') || 'none'})`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);

  const main = await page.locator('main').boundingBox();
  expect(main, `${route} should render a main landmark`).not.toBeNull();
  expect(main!.width).toBeGreaterThan(width * 0.9);
}

for (const viewport of VIEWPORTS) {
  test(`no horizontal overflow or clipped main content at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const route of PUBLIC_ROUTES) {
      await assertRouteLayout(page, route, viewport.width);
    }
  });

  test(`no horizontal overflow on signed-in pages at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    const account = await registerViaApi(page.context(), { displayName: 'Responsive Owner' });
    const listing = await createListingViaApi(page.context());
    const tradeIn = await createTradeInViaApi(page.context(), account);
    const routes = [
      '/account',
      '/account/exchanges',
      `/account/exchanges/${tradeIn.id}`,
      '/account/listings',
      '/account/purchases',
      '/account/sales',
      '/account/history',
      '/account/payments',
      '/account/notifications',
      '/market/new',
      `/market/${listing.id}`,
      `/market/${listing.id}/edit`,
      '/exchange/new?part=iphone-13-oled-display',
    ];
    for (const route of routes) {
      await assertRouteLayout(page, route, viewport.width);
    }
  });

  test(`no horizontal overflow on admin pages at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    await loginViaApi(page.context(), ADMIN_EMAIL, ADMIN_PASSWORD);
    const tradeIn = await createTradeInViaApi(page.context(), {
      displayName: 'ReLoop Admin',
      email: ADMIN_EMAIL,
    });
    const routes = [
      '/admin',
      '/admin/trade-ins',
      `/admin/trade-ins/${tradeIn.id}`,
      '/admin/listings',
      '/admin/reports',
      '/admin/orders',
      '/admin/users',
    ];
    for (const route of routes) {
      await assertRouteLayout(page, route, viewport.width);
    }
  });
}

test.describe('compact mobile header and dashboard layout', () => {
  test('keeps header controls inside the viewport with 44px menu target at 320px', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 568 });

    for (const signedIn of [false, true]) {
      if (signedIn) {
        await registerViaApi(page.context(), { displayName: 'Compact Header User' });
      }
      await page.goto('/');
      await page.waitForLoadState('networkidle');

      const metrics = await page.evaluate(() => {
        const toggle = document.querySelector<HTMLElement>('.menu-toggle');
        const logo = document.querySelector<HTMLElement>('.logo');
        const actions = document.querySelector<HTMLElement>('.site-header__actions');
        const toggleBox = toggle?.getBoundingClientRect();
        const logoBox = logo?.getBoundingClientRect();
        const actionsBox = actions?.getBoundingClientRect();
        return {
          toggle: toggleBox
            ? { left: toggleBox.left, right: toggleBox.right, width: toggleBox.width, height: toggleBox.height }
            : null,
          logoRight: logoBox?.right ?? 0,
          actionsRight: actionsBox?.right ?? 0,
          actionsLeft: actionsBox?.left ?? 0,
          innerWidth: window.innerWidth,
          rootScrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        };
      });

      expect(metrics.toggle, 'menu toggle should render').not.toBeNull();
      expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
      expect(metrics.actionsRight).toBeLessThanOrEqual(metrics.innerWidth + 1);
      expect(metrics.actionsRight).toBeGreaterThan(0);
      expect(metrics.toggle!.right).toBeLessThanOrEqual(metrics.innerWidth + 1);
      expect(metrics.toggle!.width).toBeGreaterThanOrEqual(44);
      expect(metrics.toggle!.height).toBeGreaterThanOrEqual(44);
      expect(metrics.logoRight).toBeLessThan(metrics.actionsLeft + 1);
      expect(metrics.actionsRight).toBeLessThanOrEqual(metrics.innerWidth - 8);
    }
  });

  test('wraps dashboard tabs instead of hiding them in horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await registerViaApi(page.context(), { displayName: 'Tab Wrap User' });
    await page.goto('/account');
    await page.waitForLoadState('networkidle');

    const tabs = page.locator('.dash__tabs');
    await expect(tabs).toBeVisible();
    const metrics = await tabs.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const links = Array.from(element.querySelectorAll<HTMLElement>('.dash__tab'));
      return {
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        left: box.left,
        right: box.right,
        innerWidth: window.innerWidth,
        maxLinkRight: Math.max(...links.map((link) => link.getBoundingClientRect().right)),
        linkCount: links.length,
      };
    });

    expect(metrics.linkCount).toBeGreaterThan(5);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    expect(metrics.maxLinkRight).toBeLessThanOrEqual(metrics.innerWidth + 1);
    await expect(page.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
  });

  test('keeps account menu within the viewport and scrollable on short screens', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    await registerViaApi(page.context(), { displayName: 'Compact Menu User' });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: /Account menu/i }).click();
    const panel = page.getByRole('menu', { name: 'Account' });
    await expect(panel).toBeVisible();

    const fit = await panel.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        overflowY: style.overflowY,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      };
    });

    expect(fit.left).toBeGreaterThanOrEqual(0);
    expect(fit.right).toBeLessThanOrEqual(fit.innerWidth + 1);
    expect(fit.top).toBeGreaterThanOrEqual(0);
    expect(fit.bottom).toBeLessThanOrEqual(fit.innerHeight + 1);
    expect(fit.overflowY).toBe('auto');

    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /Account menu/i }).click();
    const landscapePanel = page.getByRole('menu', { name: 'Account' });
    await expect(landscapePanel).toBeVisible();
    const landscapeFit = await landscapePanel.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        overflowY: getComputedStyle(element).overflowY,
      };
    });
    expect(landscapeFit.left).toBeGreaterThanOrEqual(0);
    expect(landscapeFit.right).toBeLessThanOrEqual(landscapeFit.innerWidth + 1);
    expect(landscapeFit.top).toBeGreaterThanOrEqual(0);
    expect(landscapeFit.bottom).toBeLessThanOrEqual(landscapeFit.innerHeight + 1);
    expect(landscapeFit.overflowY).toBe('auto');
  });
});

const SHORT_LANDSCAPE_VIEWPORTS = [
  { name: 'compact-landscape', width: 667, height: 375 },
  { name: 'phone-landscape', width: 844, height: 390 },
];

async function assertNoHorizontalOverflow(page: Page, label: string, width: number) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `${label} overflows at ${width}px`).toBeLessThanOrEqual(
    metrics.innerWidth + 1,
  );
}

test.describe('short landscape screens', () => {
  for (const viewport of SHORT_LANDSCAPE_VIEWPORTS) {
    test(`booking flow fits at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto('/book?repair=phone-battery&student=1');
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('complementary', { name: 'Booking summary' })).toBeVisible();
      await assertNoHorizontalOverflow(page, 'booking start', viewport.width);

      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(
        page.getByRole('heading', { level: 2, name: 'How would you like to hand it over?' }),
      ).toBeVisible();
      await assertNoHorizontalOverflow(page, 'booking handover', viewport.width);

      const dates = page.getByRole('group', { name: 'Available dates' });
      await expect(dates).toBeVisible();
      await dates.locator('button:not([disabled])').first().click();
      const times = page.getByRole('group', { name: 'Available times' });
      await expect(times).toBeVisible();
      await times.locator('button:not([disabled])').first().click();
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Who are we fixing it for?' }),
      ).toBeVisible();
      await assertNoHorizontalOverflow(page, 'booking details', viewport.width);

      const continueButton = page.getByRole('button', { name: 'Continue' });
      await continueButton.scrollIntoViewIfNeeded();
      await expect(continueButton).toBeVisible();
    });
  }

  test('photo zoom dialog stays inside short landscape viewports', async ({ page }) => {
    test.setTimeout(120_000);
    await registerViaApi(page.context(), { displayName: 'Zoom Tester' });
    const listing = await createListingViaApi(page.context());

    for (const viewport of SHORT_LANDSCAPE_VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/market/${listing.id}`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading', { level: 1, name: listing.title })).toBeVisible();
      await assertNoHorizontalOverflow(page, 'listing detail', viewport.width);

      const zoomButton = page.getByRole('button', { name: 'Zoom photo' });
      await zoomButton.scrollIntoViewIfNeeded();
      await zoomButton.click();

      const dialog = page.getByRole('dialog', { name: `Enlarged photo: Photos of ${listing.title}` });
      await expect(dialog).toBeVisible();

      const fit = await page.evaluate(() => {
        const dialogEl = document.querySelector<HTMLElement>('.photo-zoom');
        const close = dialogEl?.querySelector<HTMLElement>('.photo-zoom__close');
        const stage = dialogEl?.querySelector<HTMLElement>('.photo-zoom__stage');
        const dialogBox = dialogEl?.getBoundingClientRect();
        const closeBox = close?.getBoundingClientRect();
        const stageBox = stage?.getBoundingClientRect();
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          dialog: dialogBox
            ? { left: dialogBox.left, top: dialogBox.top, right: dialogBox.right, bottom: dialogBox.bottom }
            : null,
          close: closeBox
            ? {
                top: closeBox.top,
                bottom: closeBox.bottom,
                width: closeBox.width,
                height: closeBox.height,
              }
            : null,
          stageHeight: stageBox?.height ?? 0,
        };
      });

      expect(fit.dialog, 'zoom dialog should render').not.toBeNull();
      expect(fit.dialog!.left).toBeGreaterThanOrEqual(-1);
      expect(fit.dialog!.top).toBeGreaterThanOrEqual(-1);
      expect(fit.dialog!.right).toBeLessThanOrEqual(fit.innerWidth + 1);
      expect(fit.dialog!.bottom).toBeLessThanOrEqual(fit.innerHeight + 1);
      expect(fit.close, 'zoom close button should render').not.toBeNull();
      expect(fit.close!.width).toBeGreaterThanOrEqual(44);
      expect(fit.close!.height).toBeGreaterThanOrEqual(44);
      expect(fit.close!.top).toBeGreaterThanOrEqual(0);
      expect(fit.close!.bottom).toBeLessThanOrEqual(fit.innerHeight + 1);
      expect(fit.stageHeight).toBeGreaterThan(40);

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(zoomButton).toBeFocused();
    }
  });
});

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('opens, closes on link click, and Escape returns focus to the toggle', async ({ page }) => {
    await page.goto('/');

    const primaryNav = page.getByRole('navigation', { name: 'Primary', exact: true });
    await expect(primaryNav).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Mobile', exact: true })).toBeHidden();

    const toggle = page.getByRole('button', { name: 'Open menu' });
    await toggle.click();

    await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    const mobileNav = page.getByRole('navigation', { name: 'Mobile', exact: true });
    await expect(mobileNav).toBeVisible();

    await mobileNav.getByRole('link', { name: 'Repairs & prices' }).click();
    await expect(page).toHaveURL(/\/services$/);
    await expect(mobileNav).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');

    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(mobileNav).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(mobileNav).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });

  test('keyboard users can skip straight to the main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /skip to main content/i });
    await expect(skipLink).toBeFocused();
    await skipLink.press('Enter');
    await expect(page.locator('#main-content')).toBeVisible();
  });
});

test('header navigation marks the current section', async ({ page }) => {
  await page.goto('/services');
  const primaryNav = page.getByRole('navigation', { name: 'Primary', exact: true });
  await expect(primaryNav.getByRole('link', { name: 'Repairs & prices' })).toHaveAttribute('aria-current', 'page');
});

test('home page calls to action route to the booking flow', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Book a repair/i }).first().click();
  await expect(page).toHaveURL(/\/book$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/back in the loop/i);
});

test('home hero displays the self-hosted bench photo with attribution', async ({ page }) => {
  await page.goto('/');
  const photo = page.locator('.hero__photo-print img');
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute('alt', /technician repairing a smartphone/i);
  await expect(photo).toHaveAttribute('srcset', /repair-bench-800\.jpg 800w.*repair-bench-1200\.jpg 1200w/);

  const loaded = await photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);
  expect(loaded).toBe(true);

  const credit = page.getByRole('link', { name: /Tima Miroshnichenko/i });
  await expect(credit).toHaveAttribute(
    'href',
    'https://www.pexels.com/photo/man-person-smartphone-broken-6755092/',
  );
  await expect(credit).toHaveAttribute('target', '_blank');
});

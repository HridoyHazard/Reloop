import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 667 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
];

const ROUTES = [
  '/',
  '/services',
  '/how-it-works',
  '/impact',
  '/help',
  '/book?repair=phone-battery&student=1',
  '/manage',
  '/booking/RL-MISSING1',
  '/does-not-exist',
];

for (const viewport of VIEWPORTS) {
  test(`no horizontal overflow or clipped main content at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const route of ROUTES) {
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
        `${route} overflows at ${viewport.width}px (offenders: ${metrics.offenders.join(', ') || 'none'})`,
      ).toBeLessThanOrEqual(metrics.innerWidth + 1);

      const main = await page.locator('main').boundingBox();
      expect(main, `${route} should render a main landmark`).not.toBeNull();
      expect(main!.width).toBeGreaterThan(viewport.width * 0.9);
    }
  });
}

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

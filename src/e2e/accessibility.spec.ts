import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  createListingViaApi,
  createTradeInViaApi,
  loginViaApi,
  registerViaApi,
} from './helpers';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.slice(0, 3).map((node) => `${node.target.join(' ')} || ${node.html.slice(0, 180)} || ${node.failureSummary?.replace(/\s+/g, ' ').slice(0, 260)}`),
  }));
  expect(summary, `axe violations on ${label}`).toEqual([]);
}

interface PageEntry {
  path: string | ((ids: { listingId: string; tradeInId: string }) => string);
  name: string;
  auth?: 'user' | 'owner' | 'admin';
  needsTradeIn?: boolean;
  ready?: (page: Page) => Promise<void>;
}

const waitForHeading = async (page: Page) => {
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
};

const PAGES: PageEntry[] = [
  { path: '/', name: 'home' },
  { path: '/services', name: 'services' },
  { path: '/how-it-works', name: 'how it works' },
  { path: '/impact', name: 'impact' },
  { path: '/help', name: 'help' },
  {
    path: '/book?repair=phone-battery&student=1',
    name: 'booking start',
  },
  {
    path: '/book?repair=phone-battery&student=1',
    name: 'booking handover step',
    ready: async (page) => {
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByRole('group', { name: 'Available dates' })).toBeVisible();
    },
  },
  {
    path: '/book?repair=phone-battery&student=1',
    name: 'booking details step with errors',
    ready: async (page) => {
      await page.getByRole('button', { name: 'Continue' }).click();
      const dates = page.getByRole('group', { name: 'Available dates' });
      await expect(dates).toBeVisible();
      await dates.locator('button:not([disabled])').first().click();
      const times = page.getByRole('group', { name: 'Available times' });
      await expect(times).toBeVisible();
      await times.locator('button:not([disabled])').first().click();
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByRole('group', { name: 'There is a problem' })).toBeFocused();
    },
  },
  { path: '/manage', name: 'manage booking' },
  { path: '/booking/RL-MISSING1', name: 'confirmation fallback' },
  { path: '/does-not-exist', name: 'not found' },

  // Parts exchange and marketplace public pages.
  { path: '/exchange', name: 'exchange landing', ready: waitForHeading },
  { path: '/exchange/parts', name: 'exchange parts', ready: waitForHeading },
  {
    path: '/exchange/parts/iphone-13-oled-display',
    name: 'exchange part detail',
    ready: waitForHeading,
  },
  { path: '/market', name: 'used parts marketplace', ready: waitForHeading },
  { path: '/market/missing-listing', name: 'listing not found', ready: waitForHeading },
  { path: '/login', name: 'sign in', ready: waitForHeading },
  { path: '/register', name: 'register', ready: waitForHeading },

  // Signed-in account and form pages.
  { path: '/market/new', name: 'list a used part', auth: 'user', ready: waitForHeading },
  {
    path: '/exchange/new?part=iphone-13-oled-display',
    name: 'start an exchange (signed in)',
    auth: 'user',
    ready: waitForHeading,
  },
  { path: '/account', name: 'account overview', auth: 'user', ready: waitForHeading },
  { path: '/account/exchanges', name: 'account exchanges', auth: 'user', ready: waitForHeading },
  { path: '/account/listings', name: 'account listings', auth: 'user', ready: waitForHeading },
  { path: '/account/purchases', name: 'account purchases', auth: 'user', ready: waitForHeading },
  { path: '/account/sales', name: 'account sales', auth: 'user', ready: waitForHeading },
  { path: '/account/history', name: 'account exchange history', auth: 'user', ready: waitForHeading },
  { path: '/account/payments', name: 'account payment history', auth: 'user', ready: waitForHeading },
  {
    path: '/account/notifications',
    name: 'account notifications',
    auth: 'user',
    ready: waitForHeading,
  },

  // Seeded listing and exchange request pages.
  {
    path: (ids) => `/market/${ids.listingId}`,
    name: 'listing detail (signed in)',
    auth: 'owner',
    ready: waitForHeading,
  },
  {
    path: (ids) => `/market/${ids.listingId}/edit`,
    name: 'edit listing',
    auth: 'owner',
    ready: waitForHeading,
  },
  {
    path: (ids) => `/account/exchanges/${ids.tradeInId}`,
    name: 'exchange request detail',
    auth: 'owner',
    ready: waitForHeading,
  },

  // Admin console.
  { path: '/admin', name: 'admin overview', auth: 'admin', ready: waitForHeading },
  { path: '/admin/trade-ins', name: 'admin trade-ins', auth: 'admin', ready: waitForHeading },
  {
    path: (ids) => `/admin/trade-ins/${ids.tradeInId}`,
    name: 'admin trade-in assessment',
    auth: 'admin',
    needsTradeIn: true,
    ready: waitForHeading,
  },
  { path: '/admin/listings', name: 'admin listings', auth: 'admin', ready: waitForHeading },
  { path: '/admin/reports', name: 'admin reports', auth: 'admin', ready: waitForHeading },
  { path: '/admin/orders', name: 'admin orders', auth: 'admin', ready: waitForHeading },
  { path: '/admin/users', name: 'admin users', auth: 'admin', ready: waitForHeading },
];

for (const entry of PAGES) {
  test(`${entry.name} has no automated WCAG A/AA violations`, async ({ page }) => {
    const ids = { listingId: '', tradeInId: '' };

    if (entry.auth === 'user') {
      await registerViaApi(page.context(), { displayName: 'Axe Student' });
    } else if (entry.auth === 'owner') {
      const account = await registerViaApi(page.context(), { displayName: 'Axe Owner' });
      const listing = await createListingViaApi(page.context());
      const tradeIn = await createTradeInViaApi(page.context(), account);
      ids.listingId = listing.id;
      ids.tradeInId = tradeIn.id;
    } else if (entry.auth === 'admin') {
      await loginViaApi(page.context(), ADMIN_EMAIL, ADMIN_PASSWORD);
      if (entry.needsTradeIn) {
        const tradeIn = await createTradeInViaApi(page.context(), {
          displayName: 'ReLoop Admin',
          email: ADMIN_EMAIL,
        });
        ids.tradeInId = tradeIn.id;
      }
    }

    const path = typeof entry.path === 'function' ? entry.path(ids) : entry.path;
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    if (entry.ready) await entry.ready(page);
    await scan(page, entry.name);
  });
}

test('keyboard focus is clearly visible on interactive controls', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');

  const outline = await page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) return null;
    const style = getComputedStyle(element);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      boxShadow: style.boxShadow,
    };
  });

  expect(outline).not.toBeNull();
  const hasVisibleFocus =
    (outline!.outlineStyle !== 'none' && parseFloat(outline!.outlineWidth) >= 2) ||
    (outline!.boxShadow !== 'none' && outline!.boxShadow.length > 0);
  expect(hasVisibleFocus, JSON.stringify(outline)).toBe(true);
});

test('reduced motion removes long animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  const longAnimations = await page.evaluate(() => {
    return Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .map((element) => {
        const style = getComputedStyle(element);
        const durations = style.animationDuration.split(',').map((value) => parseFloat(value) || 0);
        const longest = Math.max(...durations);
        const isMarquee = style.animationName !== 'none' && style.animationIterationCount === 'infinite';
        return { className: String(element.className), duration: longest, isMarquee };
      })
      .filter((entry) => entry.duration > 0.01 && entry.isMarquee)
      .slice(0, 5);
  });

  expect(longAnimations).toEqual([]);
});

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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

const PAGES: Array<{ path: string; name: string; ready?: (page: Page) => Promise<void> }> = [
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
];

for (const entry of PAGES) {
  test(`${entry.name} has no automated WCAG A/AA violations`, async ({ page }) => {
    await page.goto(entry.path);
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

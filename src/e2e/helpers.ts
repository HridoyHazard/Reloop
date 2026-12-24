import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type BrowserContext, type Page } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const BASE_URL = `http://127.0.0.1:${process.env.E2E_PORT || 8799}`;
// Keep these in sync with playwright.config.ts webServer.env.
export const ADMIN_EMAIL = 'admin@reloop.test';
export const ADMIN_PASSWORD = 'reloop-e2e-admin-password';
export const TEST_PASSWORD = 'correct horse battery staple';
// A real licensed JPEG from the site, used as the seller's fixture photo.
export const FIXTURE_PHOTO = path.join(__dirname, '../../public/images/repair-bench-800.jpg');

let sequence = 0;

export function uniqueEmail(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now()}-${sequence}-${Math.random().toString(36).slice(2, 7)}@ucl.ac.uk`;
}

async function cookieValue(context: BrowserContext, name: string): Promise<string> {
  const state = await context.storageState();
  return state.cookies.find((cookie) => cookie.name === name)?.value ?? '';
}

export async function csrfToken(context: BrowserContext): Promise<string> {
  await context.request.get(`${BASE_URL}/api/auth/me`);
  const token = await cookieValue(context, 'reloop_csrf');
  if (!token) throw new Error('No CSRF cookie returned by the server');
  return token;
}

export interface TestAccount {
  email: string;
  displayName: string;
  password: string;
}

export async function registerViaApi(
  context: BrowserContext,
  overrides: Partial<TestAccount> = {},
): Promise<TestAccount> {
  const csrf = await csrfToken(context);
  const account: TestAccount = {
    displayName: overrides.displayName ?? 'E2E Student',
    email: overrides.email ?? uniqueEmail('e2e'),
    password: overrides.password ?? TEST_PASSWORD,
  };
  const res = await context.request.post(`${BASE_URL}/api/auth/register`, {
    headers: { 'X-CSRF-Token': csrf },
    data: account,
  });
  if (!res.ok()) throw new Error(`register failed (${res.status()}): ${await res.text()}`);
  return account;
}

export async function loginViaApi(
  context: BrowserContext,
  email: string,
  password: string,
): Promise<void> {
  const csrf = await csrfToken(context);
  const res = await context.request.post(`${BASE_URL}/api/auth/login`, {
    headers: { 'X-CSRF-Token': csrf },
    data: { email, password },
  });
  if (!res.ok()) throw new Error(`login failed (${res.status()}): ${await res.text()}`);
}

export async function uploadFixtureViaApi(
  context: BrowserContext,
  purpose: 'listing' | 'tradein',
): Promise<string> {
  const csrf = await cookieValue(context, 'reloop_csrf');
  const res = await context.request.post(`${BASE_URL}/api/images`, {
    headers: { 'X-CSRF-Token': csrf },
    multipart: {
      purpose,
      image: {
        name: 'fixture-photo.jpg',
        mimeType: 'image/jpeg',
        buffer: fs.readFileSync(FIXTURE_PHOTO),
      },
    },
  });
  if (!res.ok()) throw new Error(`upload failed (${res.status()}): ${await res.text()}`);
  const body = (await res.json()) as { data: { image: { id: string } } };
  return body.data.image.id;
}

export async function createListingViaApi(
  context: BrowserContext,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; title: string }> {
  const csrf = await cookieValue(context, 'reloop_csrf');
  const imageId = await uploadFixtureViaApi(context, 'listing');
  const res = await context.request.post(`${BASE_URL}/api/market/listings`, {
    headers: { 'X-CSRF-Token': csrf },
    data: {
      title: 'E2E fixture listing — iPhone 13 screen',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      pricePence: 8500,
      description: 'Genuine pull from a working phone, tested before removal.',
      defects: 'Light scratch on the top edge.',
      compatibility: 'iPhone 13',
      imageIds: [imageId],
      ...overrides,
    },
  });
  if (!res.ok()) throw new Error(`create listing failed (${res.status()}): ${await res.text()}`);
  const body = (await res.json()) as { data: { listing: { id: string; title: string } } };
  return body.data.listing;
}

export async function createTradeInViaApi(
  context: BrowserContext,
  account: { displayName: string; email: string },
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; reference: string }> {
  const csrf = await cookieValue(context, 'reloop_csrf');
  const imageId = await uploadFixtureViaApi(context, 'tradein');
  const res = await context.request.post(`${BASE_URL}/api/exchange/requests`, {
    headers: { 'X-CSRF-Token': csrf },
    data: {
      partSlug: 'iphone-13-oled-display',
      oldPart: {
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 11',
        condition: 'good',
        ageMonths: 24,
        specs: '64GB',
        defects: 'Light scratches on the back glass.',
      },
      imageIds: [imageId],
      contact: {
        name: account.displayName,
        email: account.email,
        phone: '07700 900123',
      },
      fulfilment: 'collection',
      addressLine: '',
      postcode: '',
      ...overrides,
    },
  });
  if (!res.ok()) throw new Error(`create trade-in failed (${res.status()}): ${await res.text()}`);
  const body = (await res.json()) as { data: { request: { id: string; reference: string } } };
  return body.data.request;
}

export async function registerViaUi(
  page: Page,
  input: { displayName?: string; email?: string; password?: string } = {},
): Promise<TestAccount> {
  const account: TestAccount = {
    displayName: input.displayName ?? 'E2E Student',
    email: input.email ?? uniqueEmail('ui'),
    password: input.password ?? TEST_PASSWORD,
  };
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill(account.displayName);
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/account$/);
  return account;
}

export async function loginViaUi(
  page: Page,
  email: string,
  password: string,
  next?: string,
): Promise<void> {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

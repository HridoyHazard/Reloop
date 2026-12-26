import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { TINY_PNG } from '../images/test-fixtures.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();
const PASSWORD = 'correct horse battery staple';

let tempDir;
let dataFile;
let uploadDir;
let repositories;
let app;

const listingBody = (imageIds, overrides = {}) => ({
  title: 'iPhone 13 OLED screen assembly',
  category: 'phone',
  brand: 'Apple',
  model: 'iPhone 13',
  condition: 'good',
  pricePence: 8500,
  description: 'Genuine pull from a working phone, no dead pixels.',
  defects: 'Light scratches on the glass edge.',
  compatibility: 'iPhone 13 A2633',
  imageIds,
  ...overrides,
});

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-saved-searches-api-'));
  dataFile = path.join(tempDir, 'bookings.json');
  uploadDir = path.join(tempDir, 'uploads');
  repositories = createRepositories(createMemoryDatabase());
  app = createApp({
    dataFile,
    now: () => NOW,
    rateLimit: false,
    repositories,
    uploadDir,
    allowedOrigins: ['http://localhost:5173'],
  });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function setCookie(response, name) {
  const cookies = response.headers['set-cookie'] ?? [];
  const header = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!header) return null;
  const pair = header.split(';')[0];
  return { header, pair, value: decodeURIComponent(pair.slice(name.length + 1)) };
}

async function csrfFor() {
  const res = await request(app).get('/api/auth/me');
  const csrf = setCookie(res, 'reloop_csrf');
  return { pair: csrf.pair, token: csrf.value };
}

async function registerUser(overrides = {}) {
  const csrf = await csrfFor();
  const res = await request(app)
    .post('/api/auth/register')
    .set('Cookie', csrf.pair)
    .set('X-CSRF-Token', csrf.token)
    .send({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
      ...overrides,
    });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { csrf, session: setCookie(res, 'reloop_session'), user: res.body.data.user };
}

async function registerAdmin() {
  const admin = await registerUser({ email: 'admin@reloop.test', displayName: 'ReLoop Admin' });
  await repositories.users.update(admin.user.id, { role: 'admin' });
  return { ...admin, user: { ...admin.user, role: 'admin' } };
}

function call(method, route, { user, body, csrf, headers = {} } = {}) {
  const req = request(app)[method](route);
  const cookies = [csrf?.pair, user?.csrf?.pair, user?.session?.pair].filter(Boolean).join('; ');
  const token = csrf?.token ?? user?.csrf?.token;
  if (cookies) req.set('Cookie', cookies);
  if (token && method !== 'get') req.set('X-CSRF-Token', token);
  for (const [key, value] of Object.entries(headers)) req.set(key, value);
  if (body !== undefined) req.send(body);
  return req;
}

async function uploadListingPhoto(user, buffer = TINY_PNG) {
  const res = await request(app)
    .post('/api/images')
    .set('Cookie', [user.csrf.pair, user.session.pair].join('; '))
    .set('X-CSRF-Token', user.csrf.token)
    .field('purpose', 'listing')
    .attach('image', buffer, { filename: 'part.png', contentType: 'image/png' });
  if (res.status !== 201) throw new Error(`upload failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.image;
}

async function createListingFor(user, overrides = {}) {
  const photo = await uploadListingPhoto(user);
  const res = await call('post', '/api/market/listings', {
    user,
    body: listingBody([photo.id], overrides),
  });
  if (res.status !== 201) throw new Error(`create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.listing;
}

async function saveSearchFor(user, filters) {
  const res = await call('post', '/api/saved-searches', { user, body: filters });
  if (res.status !== 201) throw new Error(`save failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.savedSearch;
}

async function insertRemovedListing(sellerId, overrides = {}) {
  return repositories.listings.insert({
    sellerId,
    title: 'Spare part',
    description: 'A spare part from a working device.',
    defects: 'Light wear only.',
    compatibility: '',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 13',
    condition: 'good',
    pricePence: 2500,
    imageIds: ['img-placeholder'],
    status: 'removed',
    moderation: { state: 'removed', reason: 'Removed by seller', by: sellerId, at: NOW_ISO },
    views: 0,
    publishedAt: NOW_ISO,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  });
}

describe('saved searches API', () => {
  it('saves, lists and removes a signed-in buyer search with a readable summary', async () => {
    const buyer = await registerUser();

    const res = await call('post', '/api/saved-searches', {
      user: buyer,
      body: {
        category: 'phone',
        brand: ' Apple ',
        condition: 'good',
        minPrice: 1000,
        maxPrice: 9000,
        q: '  screen ',
        sort: 'price-asc',
        page: 3,
      },
    });

    expect(res.status).toBe(201);
    const saved = res.body.data.savedSearch;
    expect(saved).toMatchObject({
      filters: {
        category: 'phone',
        brand: 'Apple',
        condition: 'good',
        minPrice: 1000,
        maxPrice: 9000,
        q: 'screen',
      },
      summary: 'Phones · Apple · Good · £10–£90 · “screen”',
      createdAt: NOW_ISO,
    });
    expect(saved).not.toHaveProperty('_id');
    expect(await repositories.savedSearches.count({ userId: buyer.user.id })).toBe(1);

    const list = await call('get', '/api/saved-searches', { user: buyer });
    expect(list.status).toBe(200);
    expect(list.body.data.savedSearches).toEqual([saved]);

    const removed = await call('delete', `/api/saved-searches/${saved.id}`, { user: buyer });
    expect(removed.status).toBe(204);
    expect(await repositories.savedSearches.count({ userId: buyer.user.id })).toBe(0);
  });

  it('rejects empty filters, invalid enums, reversed price bounds and caps at 20 searches', async () => {
    const buyer = await registerUser();

    const empty = await call('post', '/api/saved-searches', { user: buyer, body: { q: '   ' } });
    expect(empty.status).toBe(422);
    expect(empty.body.error).toMatchObject({
      code: 'validation_error',
      details: [{ field: 'filters', message: 'Choose at least one filter to save' }],
    });

    const invalid = await call('post', '/api/saved-searches', {
      user: buyer,
      body: { category: 'toaster' },
    });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.details[0]).toMatchObject({ field: 'category' });

    const reversed = await call('post', '/api/saved-searches', {
      user: buyer,
      body: { minPrice: 5000, maxPrice: 1000 },
    });
    expect(reversed.status).toBe(422);
    expect(reversed.body.error.details[0]).toMatchObject({
      field: 'maxPrice',
      message: 'Maximum price must be at least the minimum price',
    });

    await repositories.savedSearches.insertMany(
      Array.from({ length: 20 }, (_, index) => ({
        userId: buyer.user.id,
        filters: { category: 'phone', q: `search-${index}` },
        createdAt: NOW_ISO,
      })),
    );

    const overLimit = await call('post', '/api/saved-searches', {
      user: buyer,
      body: { category: 'phone' },
    });
    expect(overLimit.status).toBe(409);
    expect(overLimit.body.error).toEqual({
      code: 'saved_search_limit',
      message: 'You can save up to 20 searches. Delete one before adding another.',
    });
  });

  it('requires authentication and hides another user’s saved search behind 404', async () => {
    const owner = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const saved = await saveSearchFor(owner, { category: 'phone' });

    const signedOutList = await call('get', '/api/saved-searches');
    expect(signedOutList.status).toBe(401);
    const signedOutCreate = await call('post', '/api/saved-searches', { body: { category: 'phone' } });
    expect(signedOutCreate.status).toBe(403);
    expect(signedOutCreate.body.error.code).toBe('csrf_failed');

    const missingCsrf = await call('post', '/api/saved-searches', {
      user: owner,
      body: { category: 'phone' },
      csrf: { token: '' },
    });
    expect(missingCsrf.status).toBe(403);

    const crossUserDelete = await call('delete', `/api/saved-searches/${saved.id}`, { user: other });
    expect(crossUserDelete.status).toBe(404);
    expect(crossUserDelete.body.error).toEqual({
      code: 'not_found',
      message: "We couldn't find that saved search.",
    });
    expect(await repositories.savedSearches.count({ userId: owner.user.id })).toBe(1);

    const otherList = await call('get', '/api/saved-searches', { user: other });
    expect(otherList.body.data.savedSearches).toEqual([]);
  });
});

describe('saved-search price and availability alerts', () => {
  it('notifies matching buyers once when a seller publishes a listing, never the seller or non-matches', async () => {
    const seller = await registerUser();
    const matchingBuyer = await registerUser({
      email: 'buyer@ucl.ac.uk',
      displayName: 'Matching Buyer',
    });
    const otherBuyer = await registerUser({
      email: 'other@ucl.ac.uk',
      displayName: 'Other Buyer',
    });

    await saveSearchFor(matchingBuyer, { category: 'phone', brand: 'Apple', q: 'screen' });
    await saveSearchFor(matchingBuyer, { category: 'phone', condition: 'good', maxPrice: 9000 });
    await saveSearchFor(otherBuyer, { category: 'laptop' });
    await saveSearchFor(seller, { category: 'phone', brand: 'Apple' });

    const listing = await createListingFor(seller);

    const buyerNotifications = await repositories.notifications.findMany({
      userId: matchingBuyer.user.id,
      type: 'saved_search_match',
    });
    expect(buyerNotifications).toHaveLength(1);
    expect(buyerNotifications[0]).toMatchObject({
      userId: matchingBuyer.user.id,
      type: 'saved_search_match',
      title: 'A new part matches your saved search',
      link: `/market/${listing.id}`,
      readAt: null,
      createdAt: NOW_ISO,
    });
    expect(buyerNotifications[0].body).toContain(listing.title);
    expect(buyerNotifications[0].body).toContain('£85');

    expect(
      await repositories.notifications.count({
        userId: otherBuyer.user.id,
        type: 'saved_search_match',
      }),
    ).toBe(0);
    expect(
      await repositories.notifications.count({
        userId: seller.user.id,
        type: 'saved_search_match',
      }),
    ).toBe(0);
  });

  it('notifies matching saved searches when an admin restores a removed listing', async () => {
    const seller = await registerUser();
    const buyer = await registerUser({ email: 'buyer@ucl.ac.uk', displayName: 'Buyer' });
    const admin = await registerAdmin();
    await saveSearchFor(buyer, { category: 'phone', maxPrice: 3000 });
    const listing = await insertRemovedListing(seller.user.id, {
      title: 'Restored iPhone back glass',
      pricePence: 2000,
    });

    const res = await call('post', `/api/admin/listings/${listing._id}/restore`, { user: admin });
    expect(res.status).toBe(200);

    const rows = await repositories.notifications.findMany({
      userId: buyer.user.id,
      type: 'saved_search_match',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].link).toBe(`/market/${listing._id}`);
    expect(rows[0].body).toContain('Restored iPhone back glass');
  });
});

describe('notifications API', () => {
  it('lists only the signed-in user’s notifications and marks them read', async () => {
    const owner = await registerUser();
    const other = await registerUser({ email: 'other@ucl.ac.uk', displayName: 'Other' });

    const first = await repositories.notifications.insert({
      userId: owner.user.id,
      type: 'saved_search_match',
      title: 'First alert',
      body: 'A matching part is live.',
      link: '/market/listing-1',
      readAt: null,
      createdAt: '2026-12-20T10:00:00.000Z',
    });
    const second = await repositories.notifications.insert({
      userId: owner.user.id,
      type: 'saved_search_match',
      title: 'Second alert',
      body: 'Another matching part is live.',
      link: '/market/listing-2',
      readAt: null,
      createdAt: '2026-12-20T11:00:00.000Z',
    });
    const someoneElse = await repositories.notifications.insert({
      userId: other.user.id,
      type: 'saved_search_match',
      title: 'Other alert',
      body: 'Not yours.',
      link: '/market/listing-3',
      readAt: null,
      createdAt: NOW_ISO,
    });

    const list = await call('get', '/api/notifications', { user: owner });
    expect(list.status).toBe(200);
    expect(list.body.data.notifications.map((item) => item.id)).toEqual([second._id, first._id]);
    expect(list.body.data.notifications[0]).not.toHaveProperty('_id');

    const crossRead = await call('post', `/api/notifications/${someoneElse._id}/read`, {
      user: owner,
    });
    expect(crossRead.status).toBe(404);
    expect(crossRead.body.error).toEqual({
      code: 'not_found',
      message: "We couldn't find that notification.",
    });
    expect((await repositories.notifications.findById(someoneElse._id))?.readAt).toBeNull();

    const read = await call('post', `/api/notifications/${first._id}/read`, { user: owner });
    expect(read.status).toBe(200);
    expect(read.body.data.notification).toMatchObject({ id: first._id, readAt: NOW_ISO });

    await call('post', '/api/notifications/read-all', { user: owner });
    expect(
      await repositories.notifications.count({ userId: owner.user.id, readAt: null }),
    ).toBe(0);
    expect((await repositories.notifications.findById(someoneElse._id))?.readAt).toBeNull();
  });

  it('requires a session to list notifications', async () => {
    const res = await call('get', '/api/notifications');
    expect(res.status).toBe(401);
  });

  it('filters alerts by type and marks only that type as read', async () => {
    const owner = await registerUser();
    const alert = await repositories.notifications.insert({
      userId: owner.user.id,
      type: 'saved_search_match',
      title: 'Price alert',
      body: 'A matching part is live.',
      link: '/market/listing-1',
      readAt: null,
      createdAt: NOW_ISO,
    });
    const exchangeNotice = await repositories.notifications.insert({
      userId: owner.user.id,
      type: 'tradein_submitted',
      title: 'Exchange received',
      body: 'We received your request.',
      link: '/account/exchanges/1',
      readAt: null,
      createdAt: NOW_ISO,
    });

    const list = await call('get', '/api/notifications?type=saved_search_match', {
      user: owner,
    });
    expect(list.status).toBe(200);
    expect(list.body.data.notifications.map((item) => item.id)).toEqual([alert._id]);

    const readAll = await call('post', '/api/notifications/read-all', {
      user: owner,
      body: { type: 'saved_search_match' },
    });
    expect(readAll.status).toBe(200);
    expect(readAll.body.data.updated).toBe(1);
    expect((await repositories.notifications.findById(alert._id)).readAt).toBe(NOW_ISO);
    expect(
      (await repositories.notifications.findById(exchangeNotice._id)).readAt,
    ).toBeNull();

    const invalid = await call('get', '/api/notifications?type=../bad', { user: owner });
    expect(invalid.status).toBe(422);
  });
});

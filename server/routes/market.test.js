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
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-market-api-'));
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

/**
 * @param {'get'|'post'|'patch'|'delete'|'put'} method
 * @param {string} route
 * @param {{ user?: object, body?: object, csrf?: { pair: string, token: string }, headers?: Record<string,string> }} [options]
 */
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

async function insertActiveListing(sellerId, overrides = {}) {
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
    status: 'active',
    moderation: { state: 'none', reason: null, by: null, at: null },
    views: 0,
    publishedAt: NOW_ISO,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  });
}

describe('public marketplace browsing', () => {
  it('lists active listings signed out with seller info and pagination metadata', async () => {
    const seller = await registerUser();
    const listing = await createListingFor(seller);
    await insertActiveListing(seller.user.id, {
      title: 'Hidden sold part',
      status: 'sold',
    });
    await insertActiveListing(seller.user.id, {
      title: 'Hidden removed part',
      status: 'removed',
      moderation: { state: 'removed', reason: 'Removed by seller', by: seller.user.id, at: NOW_ISO },
    });

    const res = await call('get', '/api/market/listings');
    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ total: 1, page: 1, perPage: 12, totalPages: 1 });
    expect(res.body.data.listings).toHaveLength(1);
    expect(res.body.data.listings[0]).toMatchObject({
      id: listing.id,
      title: listing.title,
      pricePence: 8500,
      status: 'active',
      seller: { id: seller.user.id, displayName: 'Ada Lovelace' },
    });
    expect(JSON.stringify(res.body.data.listings[0])).not.toContain('ada@ucl.ac.uk');
  });

  it('applies category, brand, model, condition, price, text, sort and page query filters', async () => {
    const seller = await registerUser();
    const a = await createListingFor(seller, {
      title: 'iPhone 13 OLED screen',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      pricePence: 8500,
      description: 'Genuine pull, no dead pixels.',
    });
    await createListingFor(seller, {
      title: 'MacBook Air M1 battery',
      category: 'laptop',
      brand: 'Apple',
      model: 'MacBook Air M1',
      condition: 'like-new',
      pricePence: 4500,
      description: 'Cycle count 32, holds charge well.',
    });
    await createListingFor(seller, {
      title: 'Galaxy S21 back glass',
      category: 'phone',
      brand: 'Samsung',
      model: 'Galaxy S21',
      condition: 'fair',
      pricePence: 1200,
      description: 'Glass replacement for the UK model.',
    });

    const filtered = await call(
      'get',
      '/api/market/listings?category=phone&brand=apple&model=iphone%2013&condition=good&minPrice=8000&maxPrice=9000&q=oled&sort=price-asc',
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.meta).toEqual({ total: 1, page: 1, perPage: 12, totalPages: 1 });
    expect(filtered.body.data.listings.map((row) => row.id)).toEqual([a.id]);

    const sorted = await call('get', '/api/market/listings?sort=price-asc');
    expect(sorted.body.data.listings.map((row) => row.pricePence)).toEqual([1200, 4500, 8500]);
    const desc = await call('get', '/api/market/listings?sort=price-desc');
    expect(desc.body.data.listings.map((row) => row.pricePence)).toEqual([8500, 4500, 1200]);

    const pageTwo = await call('get', '/api/market/listings?page=2');
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.meta).toEqual({ total: 3, page: 2, perPage: 12, totalPages: 1 });
    expect(pageTwo.body.data.listings).toEqual([]);
  });

  it('rejects invalid browse query parameters with field details', async () => {
    const cases = [
      ['?category=toaster', 'category'],
      ['?condition=mint', 'condition'],
      ['?sort=cheapest', 'sort'],
      ['?page=0', 'page'],
      ['?page=abc', 'page'],
      ['?minPrice=cheap', 'minPrice'],
      ['?minPrice=9000&maxPrice=100', 'maxPrice'],
    ];

    for (const [query, field] of cases) {
      const res = await call('get', `/api/market/listings${query}`);
      expect(res.status, query).toBe(422);
      expect(res.body.error.code, query).toBe('validation_error');
      expect(res.body.error.details, query).toEqual(
        expect.arrayContaining([expect.objectContaining({ field })]),
      );
    }
  });

  it('paginates across pages', async () => {
    for (let index = 0; index < 14; index += 1) {
      await insertActiveListing(`seller-${index}`, {
        title: `Part ${index}`,
        createdAt: new Date(NOW.getTime() + index * 1000).toISOString(),
        publishedAt: new Date(NOW.getTime() + index * 1000).toISOString(),
      });
    }

    const first = await call('get', '/api/market/listings');
    expect(first.body.data.listings).toHaveLength(12);
    expect(first.body.meta).toEqual({ total: 14, page: 1, perPage: 12, totalPages: 2 });

    const second = await call('get', '/api/market/listings?page=2');
    expect(second.body.data.listings).toHaveLength(2);
    expect(second.body.meta).toEqual({ total: 14, page: 2, perPage: 12, totalPages: 2 });
    expect(second.body.data.listings[0].title).toBe('Part 1');
  });

  it('serves filter facets from active listings', async () => {
    const seller = await registerUser();
    await createListingFor(seller);

    const res = await call('get', '/api/market/filters');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      categories: ['phone', 'laptop', 'tablet', 'other'],
      conditions: ['like-new', 'good', 'fair', 'for-parts'],
      brands: ['Apple'],
      models: ['iPhone 13'],
      priceRange: { minPence: 8500, maxPence: 8500 },
    });
  });

  it('shows listing detail with seller info and increments views', async () => {
    const seller = await registerUser();
    const listing = await createListingFor(seller);
    await repositories.users.update(seller.user.id, { studentStatus: 'verified' });

    const first = await call('get', `/api/market/listings/${listing.id}`);
    expect(first.status).toBe(200);
    expect(first.body.data.listing).toMatchObject({
      id: listing.id,
      views: 1,
      seller: { id: seller.user.id, displayName: 'Ada Lovelace', studentStatus: 'verified' },
    });

    const second = await call('get', `/api/market/listings/${listing.id}`);
    expect(second.body.data.listing.views).toBe(2);
  });

  it('returns 404 for removed or unknown listings', async () => {
    const listing = await insertActiveListing('seller-1', { status: 'removed' });
    expect((await call('get', `/api/market/listings/${listing._id}`)).status).toBe(404);
    expect((await call('get', '/api/market/listings/nope')).status).toBe(404);

    const sold = await insertActiveListing('seller-1', { status: 'sold' });
    const res = await call('get', `/api/market/listings/${sold._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.listing.status).toBe('sold');
  });
});

describe('seller listing management', () => {
  it('rejects creating a listing without CSRF or authentication', async () => {
    const user = await registerUser();
    const noCsrf = await call('post', '/api/market/listings', {
      user: { session: user.session },
      body: listingBody(['some-image']),
    });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('csrf_failed');

    const csrf = await csrfFor();
    const signedOut = await call('post', '/api/market/listings', {
      csrf,
      body: listingBody(['some-image']),
    });
    expect(signedOut.status).toBe(401);
    expect(signedOut.body.error.code).toBe('unauthenticated');
  });

  it('creates an active listing from a real uploaded listing photo', async () => {
    const user = await registerUser();
    const photo = await uploadListingPhoto(user);

    const res = await call('post', '/api/market/listings', {
      user,
      body: listingBody([photo.id], {
        title: '  iPhone 13 OLED screen assembly  ',
        status: 'sold',
        views: 999,
        sellerId: 'somebody-else',
      }),
    });

    expect(res.status).toBe(201);
    expect(res.body.data.listing).toMatchObject({
      id: expect.any(String),
      sellerId: user.user.id,
      title: 'iPhone 13 OLED screen assembly',
      imageIds: [photo.id],
      status: 'active',
      views: 0,
    });
    expect(res.body.data.listing).not.toHaveProperty('_id');

    const stored = await repositories.images.findById(photo.id);
    expect(stored.purpose).toBe('listing');
    expect(stored.visibility).toBe('public');
  });

  it('returns field details for invalid listing input and refuses foreign photos', async () => {
    const user = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const foreignPhoto = await uploadListingPhoto(other);

    const invalid = await call('post', '/api/market/listings', {
      user,
      body: listingBody([], { pricePence: 50 }),
    });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('validation_error');
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'imageIds' }),
        expect.objectContaining({ field: 'pricePence' }),
      ]),
    );

    const foreign = await call('post', '/api/market/listings', {
      user,
      body: listingBody([foreignPhoto.id]),
    });
    expect(foreign.status).toBe(422);
    expect(foreign.body.error.code).toBe('invalid_images');
    expect(await repositories.listings.count({})).toBe(0);
  });

  it('returns the seller’s own listings including removed ones, signed in only', async () => {
    const user = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const mine = await createListingFor(user);
    await createListingFor(other);

    const signedOut = await call('get', '/api/market/listings/mine');
    expect(signedOut.status).toBe(401);

    const deleted = await call('delete', `/api/market/listings/${mine.id}`, { user });
    expect(deleted.status).toBe(204);

    const res = await call('get', '/api/market/listings/mine', { user });
    expect(res.status).toBe(200);
    expect(res.body.data.listings).toHaveLength(1);
    expect(res.body.data.listings[0]).toMatchObject({ id: mine.id, status: 'removed' });
  });

  it('lets the owner update a listing and ignores client-owned fields', async () => {
    const user = await registerUser();
    const photo = await uploadListingPhoto(user);
    const listing = await createListingFor(user);
    const photo2 = await uploadListingPhoto(user);

    const res = await call('patch', `/api/market/listings/${listing.id}`, {
      user,
      body: {
        pricePence: 7900,
        defects: 'Charging flex needs reseating.',
        imageIds: [photo2.id],
        status: 'sold',
        views: 500,
        sellerId: 'somebody-else',
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.listing).toMatchObject({
      id: listing.id,
      pricePence: 7900,
      defects: 'Charging flex needs reseating.',
      imageIds: [photo2.id],
      status: 'active',
      views: 0,
      sellerId: user.user.id,
    });

    const detail = await call('get', `/api/market/listings/${listing.id}`);
    expect(detail.body.data.listing.pricePence).toBe(7900);
    expect(detail.body.data.listing.imageIds).toEqual([photo2.id]);

    // The replaced photo is now unreferenced and may be deleted by its owner.
    const deletePhoto = await call('delete', `/api/images/${photo.id}`, { user });
    expect(deletePhoto.status).toBe(204);
  });

  it('keeps updates owner-only, validated and blocked on sold listings', async () => {
    const user = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListingFor(user);

    const foreign = await call('patch', `/api/market/listings/${listing.id}`, {
      user: other,
      body: { pricePence: 1000 },
    });
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe('not_found');

    const unknown = await call('patch', '/api/market/listings/nope', {
      user,
      body: { pricePence: 1000 },
    });
    expect(unknown.status).toBe(404);

    const invalid = await call('patch', `/api/market/listings/${listing.id}`, {
      user,
      body: { pricePence: 50 },
    });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('validation_error');
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'pricePence' })]),
    );

    const noCsrf = await call('patch', `/api/market/listings/${listing.id}`, {
      user: { session: user.session },
      body: { pricePence: 1000 },
    });
    expect(noCsrf.status).toBe(403);

    await repositories.listings.update(listing.id, { status: 'sold' });
    const soldPatch = await call('patch', `/api/market/listings/${listing.id}`, {
      user,
      body: { pricePence: 1000 },
    });
    expect(soldPatch.status).toBe(409);
    expect(soldPatch.body.error.code).toBe('invalid_transition');
  });

  it('lets the owner remove a listing so it disappears from browse and detail', async () => {
    const user = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListingFor(user);

    const foreign = await call('delete', `/api/market/listings/${listing.id}`, { user: other });
    expect(foreign.status).toBe(404);

    const noCsrf = await call('delete', `/api/market/listings/${listing.id}`, {
      user: { session: user.session },
    });
    expect(noCsrf.status).toBe(403);

    const removed = await call('delete', `/api/market/listings/${listing.id}`, { user });
    expect(removed.status).toBe(204);

    const browse = await call('get', '/api/market/listings');
    expect(browse.body.data.listings).toEqual([]);
    expect(browse.body.meta.total).toBe(0);

    const detail = await call('get', `/api/market/listings/${listing.id}`);
    expect(detail.status).toBe(404);

    const sold = await insertActiveListing(user.user.id, {
      title: 'Sold part',
      status: 'sold',
    });
    const soldDelete = await call('delete', `/api/market/listings/${sold._id}`, { user });
    expect(soldDelete.status).toBe(409);
    expect(soldDelete.body.error.code).toBe('invalid_transition');
  });
});

describe('reporting a listing', () => {
  it('creates an open report with validation, ownership of session and CSRF', async () => {
    const seller = await registerUser();
    const reporter = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListingFor(seller);

    const noCsrf = await call('post', `/api/market/listings/${listing.id}/report`, {
      user: { session: reporter.session },
      body: { reason: 'misleading', details: 'Photo shows a different model.' },
    });
    expect(noCsrf.status).toBe(403);

    const csrf = await csrfFor();
    const signedOut = await call('post', `/api/market/listings/${listing.id}/report`, {
      csrf,
      body: { reason: 'misleading', details: 'Photo shows a different model.' },
    });
    expect(signedOut.status).toBe(401);

    const invalid = await call('post', `/api/market/listings/${listing.id}/report`, {
      user: reporter,
      body: { reason: 'misleading', details: 'x' },
    });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('validation_error');
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'details' })]),
    );

    const unknown = await call('post', '/api/market/listings/nope/report', {
      user: reporter,
      body: { reason: 'misleading', details: 'Photo shows a different model.' },
    });
    expect(unknown.status).toBe(404);

    const res = await call('post', `/api/market/listings/${listing.id}/report`, {
      user: reporter,
      body: { reason: 'misleading', details: 'Photo shows a different model.' },
    });
    expect(res.status).toBe(201);
    expect(res.body.data.report).toMatchObject({
      targetType: 'listing',
      targetId: listing.id,
      reporterId: reporter.user.id,
      reason: 'misleading',
      status: 'open',
    });
    expect(await repositories.reports.count({})).toBe(1);
  });
});

describe('admin marketplace moderation', () => {
  it('guards admin routes for signed-out and non-admin users', async () => {
    const student = await registerUser();
    const listing = await createListingFor(student);

    const signedOutList = await call('get', '/api/admin/listings');
    expect(signedOutList.status).toBe(401);

    const studentList = await call('get', '/api/admin/listings', { user: student });
    expect(studentList.status).toBe(403);
    expect(studentList.body.error.code).toBe('forbidden');

    const csrf = await csrfFor();
    const signedOutRemove = await call('post', `/api/admin/listings/${listing.id}/remove`, {
      csrf,
      body: { reason: 'Misleading photos.' },
    });
    expect(signedOutRemove.status).toBe(401);

    const studentRemove = await call('post', `/api/admin/listings/${listing.id}/remove`, {
      user: student,
      body: { reason: 'Misleading photos.' },
    });
    expect(studentRemove.status).toBe(403);
  });

  it('lists all listings with seller info for admins and filters by status', async () => {
    const seller = await registerUser();
    const admin = await registerAdmin();
    const active = await createListingFor(seller);
    const sold = await insertActiveListing(seller.user.id, { title: 'Sold part', status: 'sold' });

    const all = await call('get', '/api/admin/listings', { user: admin });
    expect(all.status).toBe(200);
    expect(all.body.data.listings).toHaveLength(2);
    for (const row of all.body.data.listings) {
      expect(row.seller).toMatchObject({ id: seller.user.id, displayName: 'Ada Lovelace' });
    }

    const filtered = await call('get', '/api/admin/listings?status=sold', { user: admin });
    expect(filtered.body.data.listings.map((row) => row.id)).toEqual([sold._id]);
    expect(active.id).not.toBe(sold._id);
  });

  it('removes a listing with a reason, audits it and notifies the seller', async () => {
    const seller = await registerUser();
    const admin = await registerAdmin();
    const listing = await createListingFor(seller);

    const shortReason = await call('post', `/api/admin/listings/${listing.id}/remove`, {
      user: admin,
      body: { reason: 'bad' },
    });
    expect(shortReason.status).toBe(422);
    expect(shortReason.body.error.code).toBe('validation_error');
    expect(shortReason.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'reason' })]),
    );

    const noCsrf = await call('post', `/api/admin/listings/${listing.id}/remove`, {
      user: { session: admin.session },
      body: { reason: 'Misleading photos.' },
    });
    expect(noCsrf.status).toBe(403);

    const res = await call('post', `/api/admin/listings/${listing.id}/remove`, {
      user: admin,
      body: { reason: 'Misleading photos.' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data.listing).toMatchObject({
      id: listing.id,
      status: 'removed',
      moderation: {
        state: 'removed',
        reason: 'Misleading photos.',
        by: admin.user.id,
      },
    });

    const audit = await repositories.auditLog.findMany({ targetId: listing.id });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'listing.remove', actorId: admin.user.id });

    const notifications = await repositories.notifications.findMany({
      userId: seller.user.id,
      type: 'listing_removed',
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].body).toContain('Misleading photos.');

    const browse = await call('get', '/api/market/listings');
    expect(browse.body.data.listings).toEqual([]);
    expect((await call('get', `/api/market/listings/${listing.id}`)).status).toBe(404);

    const unknown = await call('post', '/api/admin/listings/nope/remove', {
      user: admin,
      body: { reason: 'Misleading photos.' },
    });
    expect(unknown.status).toBe(404);
  });

  it('restores a removed listing for admins and rejects restoring active ones', async () => {
    const seller = await registerUser();
    const admin = await registerAdmin();
    const listing = await createListingFor(seller);

    const restoreActive = await call('post', `/api/admin/listings/${listing.id}/restore`, {
      user: admin,
    });
    expect(restoreActive.status).toBe(409);
    expect(restoreActive.body.error.code).toBe('invalid_transition');

    await call('post', `/api/admin/listings/${listing.id}/remove`, {
      user: admin,
      body: { reason: 'Misleading photos.' },
    });

    const restored = await call('post', `/api/admin/listings/${listing.id}/restore`, {
      user: admin,
    });
    expect(restored.status).toBe(200);
    expect(restored.body.data.listing).toMatchObject({
      id: listing.id,
      status: 'active',
      moderation: { state: 'none', reason: null },
    });

    const detail = await call('get', `/api/market/listings/${listing.id}`);
    expect(detail.status).toBe(200);

    const notifications = await repositories.notifications.findMany({
      userId: seller.user.id,
      type: 'listing_restored',
    });
    expect(notifications).toHaveLength(1);

    const unknown = await call('post', '/api/admin/listings/nope/restore', { user: admin });
    expect(unknown.status).toBe(404);
  });

  it('lists reports and resolves them, removing the reported listing when requested', async () => {
    const seller = await registerUser();
    const reporter = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const admin = await registerAdmin();
    const listing = await createListingFor(seller);

    const created = await call('post', `/api/market/listings/${listing.id}/report`, {
      user: reporter,
      body: { reason: 'misleading', details: 'The screen has undisclosed burn-in.' },
    });
    const reportId = created.body.data.report.id;

    const studentReports = await call('get', '/api/admin/reports', { user: reporter });
    expect(studentReports.status).toBe(403);

    const reports = await call('get', '/api/admin/reports', { user: admin });
    expect(reports.status).toBe(200);
    expect(reports.body.data.reports).toHaveLength(1);
    expect(reports.body.data.reports[0]).toMatchObject({
      id: reportId,
      status: 'open',
      reporter: { id: reporter.user.id, displayName: 'Grace Hopper' },
      target: { id: listing.id, title: listing.title, sellerId: seller.user.id, status: 'active' },
    });

    const badResolution = await call('post', `/api/admin/reports/${reportId}/resolve`, {
      user: admin,
      body: { resolution: 'dismissed', note: 'No action.', removeListing: true },
    });
    expect(badResolution.status).toBe(422);
    expect(badResolution.body.error.code).toBe('validation_error');
    expect(badResolution.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'removeListing' })]),
    );

    const resolved = await call('post', `/api/admin/reports/${reportId}/resolve`, {
      user: admin,
      body: {
        resolution: 'actioned',
        note: 'Burn-in is clearly visible in the photos.',
        removeListing: true,
      },
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.report).toMatchObject({
      id: reportId,
      status: 'actioned',
      resolvedBy: admin.user.id,
      resolution: 'Burn-in is clearly visible in the photos.',
    });

    const removed = await repositories.listings.findById(listing.id);
    expect(removed.status).toBe('removed');
    expect(removed.moderation.reason).toContain('Burn-in is clearly visible in the photos.');
    expect((await call('get', `/api/market/listings/${listing.id}`)).status).toBe(404);

    const audit = await repositories.auditLog.findMany({ targetId: reportId });
    expect(audit.some((entry) => entry.action === 'report.resolve')).toBe(true);
    const listingAudit = await repositories.auditLog.findMany({ targetId: listing.id });
    expect(listingAudit.some((entry) => entry.action === 'listing.remove')).toBe(true);

    const again = await call('post', `/api/admin/reports/${reportId}/resolve`, {
      user: admin,
      body: { resolution: 'dismissed', note: 'Already resolved.', removeListing: false },
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('invalid_transition');

    const unknown = await call('post', '/api/admin/reports/nope/resolve', {
      user: admin,
      body: { resolution: 'dismissed', note: 'Unknown report.', removeListing: false },
    });
    expect(unknown.status).toBe(404);
  });

  it('shows the audit trail to admins only', async () => {
    const seller = await registerUser();
    const admin = await registerAdmin();
    const listing = await createListingFor(seller);
    await call('post', `/api/admin/listings/${listing.id}/remove`, {
      user: admin,
      body: { reason: 'Misleading photos.' },
    });

    const denied = await call('get', '/api/admin/audit', { user: seller });
    expect(denied.status).toBe(403);

    const res = await call('get', '/api/admin/audit', { user: admin });
    expect(res.status).toBe(200);
    expect(res.body.data.entries).toHaveLength(1);
    expect(res.body.data.entries[0]).toMatchObject({
      actorId: admin.user.id,
      action: 'listing.remove',
      targetType: 'listing',
      targetId: listing.id,
    });
    expect(res.body.data.entries[0]).not.toHaveProperty('_id');
  });
});

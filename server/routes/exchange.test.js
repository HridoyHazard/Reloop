import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { seedParts } from '../domain/parts.js';
import { TINY_PNG } from '../images/test-fixtures.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const PASSWORD = 'correct horse battery staple';
const PART_SLUG = 'iphone-13-oled-display';

let tempDir;
let dataFile;
let uploadDir;
let repositories;
let app;
let checkoutTradeIn;

const tradeInBody = (imageIds, overrides = {}) => ({
  partSlug: PART_SLUG,
  oldPart: {
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 11',
    condition: 'good',
    ageMonths: 18,
    specs: '64 GB, unlocked',
    defects: 'Small scratch on the back glass',
  },
  imageIds,
  contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '+44 7700 900123' },
  fulfilment: 'collection',
  addressLine: '',
  postcode: '',
  ...overrides,
});

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-exchange-api-'));
  dataFile = path.join(tempDir, 'bookings.json');
  uploadDir = path.join(tempDir, 'uploads');
  repositories = createRepositories(createMemoryDatabase());
  checkoutTradeIn = vi.fn(async () => ({
    payments: { mode: 'recorded' },
    checkoutUrl: null,
  }));
  app = createApp({
    dataFile,
    now: () => NOW,
    rateLimit: false,
    repositories,
    uploadDir,
    allowedOrigins: ['http://localhost:5173'],
    checkoutTradeIn,
  });
  await seedParts({ repositories, now: () => NOW });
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

async function csrfFor(targetApp = app) {
  const res = await request(targetApp).get('/api/auth/me');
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

async function uploadTradeInPhoto(user, buffer = TINY_PNG) {
  const res = await request(app)
    .post('/api/images')
    .set('Cookie', [user.csrf.pair, user.session.pair].join('; '))
    .set('X-CSRF-Token', user.csrf.token)
    .field('purpose', 'tradein')
    .attach('image', buffer, { filename: 'old-part.png', contentType: 'image/png' });
  if (res.status !== 201) throw new Error(`upload failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.image;
}

async function submitTradeIn(user, overrides = {}) {
  const photo = await uploadTradeInPhoto(user);
  const res = await call('post', '/api/exchange/requests', {
    user,
    body: tradeInBody([photo.id], overrides),
  });
  if (res.status !== 201) throw new Error(`submit failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.request;
}

async function openTradeIn(admin, id) {
  const res = await call('post', `/api/admin/trade-ins/${id}/open`, { user: admin });
  if (res.status !== 200) throw new Error(`open failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.request;
}

async function approveTradeIn(admin, id, assessedValuePence = 5000, notes = '') {
  const res = await call('post', `/api/admin/trade-ins/${id}/assess`, {
    user: admin,
    body: { assessedValuePence, notes },
  });
  if (res.status !== 200) throw new Error(`assess failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.request;
}

describe('public exchange catalogue', () => {
  it('lists the active ReLoop exchange parts without internal ids', async () => {
    const res = await request(app).get('/api/exchange/parts');

    expect(res.status).toBe(200);
    expect(res.body.data.parts).toHaveLength(15);
    const [first] = res.body.data.parts;
    expect(first).toMatchObject({
      slug: 'iphone-13-oled-display',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      pricePence: 12900,
      stock: 4,
      active: true,
      imageIds: [],
    });
    expect(first).not.toHaveProperty('_id');
  });

  it('filters parts by category and brand', async () => {
    const phones = await request(app).get('/api/exchange/parts?category=phone');
    expect(phones.status).toBe(200);
    expect(phones.body.data.parts.length).toBeGreaterThan(0);
    expect(phones.body.data.parts.every((part) => part.category === 'phone')).toBe(true);

    const apple = await request(app).get('/api/exchange/parts?category=phone&brand=Apple');
    expect(apple.body.data.parts.length).toBeGreaterThan(0);
    expect(
      apple.body.data.parts.every((part) => part.category === 'phone' && part.brand === 'Apple'),
    ).toBe(true);

    const none = await request(app).get('/api/exchange/parts?brand=Nonexistent');
    expect(none.status).toBe(200);
    expect(none.body.data.parts).toEqual([]);
  });

  it('hides inactive parts from the public list and detail', async () => {
    const part = await repositories.parts.findOne({ slug: PART_SLUG });
    await repositories.parts.update(part._id, { active: false });

    const list = await request(app).get('/api/exchange/parts');
    expect(list.body.data.parts).toHaveLength(14);
    const detail = await request(app).get(`/api/exchange/parts/${PART_SLUG}`);
    expect(detail.status).toBe(404);
    expect(detail.body.error.code).toBe('not_found');
  });

  it('returns a single part by slug with its illustrative price', async () => {
    const res = await request(app).get(`/api/exchange/parts/${PART_SLUG}`);

    expect(res.status).toBe(200);
    expect(res.body.data.part).toMatchObject({
      slug: PART_SLUG,
      title: 'iPhone 13 OLED display assembly',
      pricePence: 12900,
      condition: 'new',
    });
    expect(res.body.data.part).not.toHaveProperty('_id');
    expect((await request(app).get('/api/exchange/parts/unknown-part')).status).toBe(404);
  });
});

describe('POST /api/exchange/estimates', () => {
  it('returns an indicative estimate computed on the server and ignores client figures', async () => {
    const res = await request(app).post('/api/exchange/estimates').send({
      category: 'phone',
      condition: 'good',
      ageMonths: 12,
      brand: 'Apple',
      partPricePence: 12900,
      estimatePence: 999999,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.estimate).toMatchObject({
      estimatePence: 5200,
      rawPence: 5200,
      capped: false,
      currency: 'GBP',
      indicative: true,
    });
  });

  it('caps the estimate at 60% of the target part price', async () => {
    const res = await request(app).post('/api/exchange/estimates').send({
      category: 'laptop',
      condition: 'like-new',
      ageMonths: 0,
      brand: 'Apple',
      partPricePence: 1000,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.estimate).toMatchObject({
      estimatePence: 600,
      rawPence: 10400,
      capped: true,
    });
  });

  it('validates the estimate request', async () => {
    const res = await request(app).post('/api/exchange/estimates').send({
      category: 'toaster',
      condition: 'good',
      ageMonths: -4,
      brand: '',
      partPricePence: 'lots',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('validation_error');
    const fields = res.body.error.details.map((detail) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['category', 'ageMonths', 'brand', 'partPricePence']));
  });
});

describe('POST /api/exchange/requests', () => {
  it('requires a signed-in account, returning 401 after CSRF passes', async () => {
    const csrf = await csrfFor();
    const res = await call('post', '/api/exchange/requests', { csrf, body: tradeInBody(['img-1']) });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('rejects a missing CSRF token before reading the request', async () => {
    const user = await registerUser();
    const res = await request(app)
      .post('/api/exchange/requests')
      .set('Cookie', user.session.pair)
      .send(tradeInBody(['img-1']));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });

  it('creates a pending request with server-computed estimate and breakdown, ignoring tampered totals', async () => {
    const user = await registerUser();
    const photo = await uploadTradeInPhoto(user);

    const res = await call('post', '/api/exchange/requests', {
      user,
      body: {
        ...tradeInBody([photo.id]),
        payablePence: 1,
        appliedCreditPence: 12900,
        estimatePence: 999999,
        status: 'approved',
        pricing: { payablePence: 1 },
        valuation: { assessedValuePence: 12900 },
        payment: { status: 'paid' },
      },
    });

    expect(res.status).toBe(201);
    const created = res.body.data.request;
    expect(created).toMatchObject({
      userId: user.user.id,
      partSlug: PART_SLUG,
      status: 'pending',
      estimatePence: 4100,
      fulfilment: 'collection',
      address: null,
      imageIds: [photo.id],
      valuation: null,
      payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
    });
    expect(created.reference).toMatch(/^EX-[0-9A-F]{8}$/);
    expect(created.pricing).toEqual({
      partPricePence: 12900,
      tradeInValuePence: 0,
      appliedCreditPence: 0,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 12900,
      currency: 'GBP',
    });
    expect(created).not.toHaveProperty('_id');

    const stored = await repositories.tradeIns.findById(created.id);
    expect(stored.status).toBe('pending');
    expect(stored.pricing.payablePence).toBe(12900);

    const notification = await repositories.notifications.findOne({
      userId: user.user.id,
      type: 'tradein_submitted',
    });
    expect(notification).toMatchObject({ link: `/account/exchanges/${created.id}`, readAt: null });
  });

  it('adds tracked postage and requires an address for postal handover', async () => {
    const user = await registerUser();
    const photo = await uploadTradeInPhoto(user);

    const missing = await call('post', '/api/exchange/requests', {
      user,
      body: tradeInBody([photo.id], { fulfilment: 'postage', addressLine: '', postcode: '' }),
    });
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe('validation_error');
    const fields = missing.body.error.details.map((detail) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['addressLine', 'postcode']));

    const ok = await call('post', '/api/exchange/requests', {
      user,
      body: tradeInBody([photo.id], {
        fulfilment: 'postage',
        addressLine: '10 Downing Street',
        postcode: 'sw1a 2aa',
      }),
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.request.address).toEqual({
      addressLine: '10 Downing Street',
      postcode: 'SW1A 2AA',
    });
    expect(ok.body.data.request.pricing).toMatchObject({ postagePence: 349, payablePence: 13249 });
  });

  it('requires between 1 and 8 photos', async () => {
    const user = await registerUser();
    const photo = await uploadTradeInPhoto(user);

    const none = await call('post', '/api/exchange/requests', {
      user,
      body: tradeInBody([]),
    });
    expect(none.status).toBe(422);
    expect(none.body.error.details.map((detail) => detail.field)).toContain('imageIds');

    const tooMany = await call('post', '/api/exchange/requests', {
      user,
      body: tradeInBody(Array.from({ length: 9 }, () => photo.id)),
    });
    expect(tooMany.status).toBe(422);
    expect(tooMany.body.error.details.map((detail) => detail.field)).toContain('imageIds');
  });

  it('refuses photos owned by someone else or uploaded for a listing', async () => {
    const owner = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const foreign = await uploadTradeInPhoto(other);
    const listingPhoto = await request(app)
      .post('/api/images')
      .set('Cookie', [owner.csrf.pair, owner.session.pair].join('; '))
      .set('X-CSRF-Token', owner.csrf.token)
      .field('purpose', 'listing')
      .attach('image', TINY_PNG, { filename: 'listing.png', contentType: 'image/png' });
    expect(listingPhoto.status).toBe(201);

    for (const imageIds of [[foreign.id], [listingPhoto.body.data.image.id], ['missing-id']]) {
      const res = await call('post', '/api/exchange/requests', {
        user: owner,
        body: tradeInBody(imageIds),
      });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('invalid_images');
    }
    expect(await repositories.tradeIns.count()).toBe(0);
  });

  it('refuses an unknown part slug', async () => {
    const user = await registerUser();
    const photo = await uploadTradeInPhoto(user);

    const res = await call('post', '/api/exchange/requests', {
      user,
      body: tradeInBody([photo.id], { partSlug: 'not-a-part' }),
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_part');
  });
});

describe('GET /api/exchange/requests', () => {
  it('lists and shows only the signed-in student’s requests', async () => {
    const owner = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const created = await submitTradeIn(owner);

    const list = await call('get', '/api/exchange/requests', { user: owner });
    expect(list.status).toBe(200);
    expect(list.body.data.requests.map((item) => item.id)).toEqual([created.id]);

    const detail = await call('get', `/api/exchange/requests/${created.id}`, { user: owner });
    expect(detail.status).toBe(200);
    expect(detail.body.data.request.id).toBe(created.id);

    const otherList = await call('get', '/api/exchange/requests', { user: other });
    expect(otherList.body.data.requests).toEqual([]);

    const foreignDetail = await call('get', `/api/exchange/requests/${created.id}`, { user: other });
    expect(foreignDetail.status).toBe(404);
    expect(foreignDetail.body.error.code).toBe('not_found');
  });

  it('requires sign-in and hides unknown requests', async () => {
    const signedOut = await call('get', '/api/exchange/requests');
    expect(signedOut.status).toBe(401);

    const user = await registerUser();
    const missing = await call('get', '/api/exchange/requests/missing', { user });
    expect(missing.status).toBe(404);
  });
});

describe('POST /api/exchange/requests/:id/cancel', () => {
  it('withdraws a pending request for its owner only', async () => {
    const owner = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const created = await submitTradeIn(owner);

    const foreign = await call('post', `/api/exchange/requests/${created.id}/cancel`, { user: other });
    expect(foreign.status).toBe(404);

    const cancelled = await call('post', `/api/exchange/requests/${created.id}/cancel`, { user: owner });
    expect(cancelled.status).toBe(204);
    expect(await repositories.tradeIns.findById(created.id)).toBeNull();

    const gone = await call('get', `/api/exchange/requests/${created.id}`, { user: owner });
    expect(gone.status).toBe(404);
  });

  it('refuses cancellation once an admin has started review', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);

    const res = await call('post', `/api/exchange/requests/${created.id}/cancel`, { user: owner });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('invalid_transition');
    expect(await repositories.tradeIns.findById(created.id)).not.toBeNull();
  });

  it('requires authentication and a CSRF token', async () => {
    const owner = await registerUser();
    const created = await submitTradeIn(owner);

    const signedOut = await call('post', `/api/exchange/requests/${created.id}/cancel`, {
      csrf: await csrfFor(),
    });
    expect(signedOut.status).toBe(401);

    const noCsrf = await request(app)
      .post(`/api/exchange/requests/${created.id}/cancel`)
      .set('Cookie', owner.session.pair);
    expect(noCsrf.status).toBe(403);
  });
});

describe('POST /api/exchange/requests/:id/checkout', () => {
  it('refuses checkout while the request is not approved', async () => {
    const owner = await registerUser();
    const created = await submitTradeIn(owner);

    const res = await call('post', `/api/exchange/requests/${created.id}/checkout`, { user: owner });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('invalid_transition');
    expect(checkoutTradeIn).not.toHaveBeenCalled();
  });

  it('refuses checkout by anyone other than the owner', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    await approveTradeIn(admin, created.id, 5000);

    const res = await call('post', `/api/exchange/requests/${created.id}/checkout`, { user: admin });
    expect(res.status).toBe(404);
    expect(checkoutTradeIn).not.toHaveBeenCalled();
  });

  it('starts checkout for an approved, unpaid request with the server pricing snapshot', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    const approved = await approveTradeIn(admin, created.id, 5000);

    const res = await call('post', `/api/exchange/requests/${created.id}/checkout`, { user: owner });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ payments: { mode: 'recorded' }, checkoutUrl: null });
    expect(checkoutTradeIn).toHaveBeenCalledTimes(1);
    const arg = checkoutTradeIn.mock.calls[0][0];
    expect(arg.request).toMatchObject({
      id: created.id,
      status: 'approved',
      pricing: { payablePence: 7900 },
    });
    expect(arg.user).toMatchObject({ id: owner.user.id });
    expect(approved.pricing.payablePence).toBe(7900);
  });

  it('lets the owner start a fresh session when the previous card attempt is still pending', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    await approveTradeIn(admin, created.id, 5000);
    await repositories.tradeIns.update(created.id, {
      payment: {
        status: 'pending',
        provider: 'stripe',
        sessionId: 'cs_previous_attempt',
        paidAt: null,
      },
    });

    const res = await call('post', `/api/exchange/requests/${created.id}/checkout`, { user: owner });

    expect(res.status).toBe(200);
    expect(checkoutTradeIn).toHaveBeenCalledTimes(1);
  });

  it('refuses a second checkout once the request is paid', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    await approveTradeIn(admin, created.id, 5000);
    await repositories.tradeIns.update(created.id, {
      payment: { status: 'paid', provider: 'recorded', sessionId: null, paidAt: NOW.toISOString() },
    });

    const res = await call('post', `/api/exchange/requests/${created.id}/checkout`, { user: owner });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('invalid_transition');
    expect(checkoutTradeIn).not.toHaveBeenCalled();
  });

  it('treats a zero balance as already settled after approval', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    const approved = await approveTradeIn(admin, created.id, 12900);
    expect(approved.payment).toMatchObject({ status: 'paid', provider: 'none' });

    const res = await call('post', `/api/exchange/requests/${created.id}/checkout`, { user: owner });
    expect(res.status).toBe(409);
    expect(checkoutTradeIn).not.toHaveBeenCalled();
  });

  it('falls back to recorded payments when no Stripe provider is configured', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const bareApp = createApp({
      dataFile,
      now: () => NOW,
      rateLimit: false,
      repositories,
      uploadDir,
      allowedOrigins: ['http://localhost:5173'],
    });
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    await approveTradeIn(admin, created.id, 5000);

    const res = await request(bareApp)
      .post(`/api/exchange/requests/${created.id}/checkout`)
      .set('Cookie', [owner.csrf.pair, owner.session.pair].join('; '))
      .set('X-CSRF-Token', owner.csrf.token);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ payments: { mode: 'recorded' }, checkoutUrl: null });
    const stored = await repositories.tradeIns.findById(created.id);
    expect(stored.payment.status).toBe('unpaid');
  });
});

describe('admin trade-in routes', () => {
  it('guards the admin area: 401 signed out, 403 for students', async () => {
    const student = await registerUser();
    const signedOut = await call('get', '/api/admin/trade-ins');
    expect(signedOut.status).toBe(401);

    const forbiddenList = await call('get', '/api/admin/trade-ins', { user: student });
    expect(forbiddenList.status).toBe(403);
    expect(forbiddenList.body.error.code).toBe('forbidden');

    const forbiddenAssess = await call('post', '/api/admin/trade-ins/anything/assess', {
      user: student,
      body: { assessedValuePence: 5000 },
    });
    expect(forbiddenAssess.status).toBe(403);

    const signedOutAssess = await call('post', '/api/admin/trade-ins/anything/assess', {
      csrf: await csrfFor(),
      body: { assessedValuePence: 5000 },
    });
    expect(signedOutAssess.status).toBe(401);
  });

  it('lists the queue with student details and filters by status', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);

    const list = await call('get', '/api/admin/trade-ins', { user: admin });
    expect(list.status).toBe(200);
    expect(list.body.data.requests).toHaveLength(1);
    expect(list.body.data.requests[0]).toMatchObject({
      id: created.id,
      status: 'pending',
      student: {
        id: owner.user.id,
        displayName: 'Ada Lovelace',
        email: 'ada@ucl.ac.uk',
        studentStatus: 'verified',
      },
    });

    const filtered = await call('get', '/api/admin/trade-ins?status=pending', { user: admin });
    expect(filtered.body.data.requests).toHaveLength(1);
    const empty = await call('get', '/api/admin/trade-ins?status=rejected', { user: admin });
    expect(empty.body.data.requests).toEqual([]);
  });

  it('keeps GET read-only and opens a pending request only through the explicit action', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);

    const readOnly = await call('get', `/api/admin/trade-ins/${created.id}`, { user: admin });
    expect(readOnly.status).toBe(200);
    expect(readOnly.body.data.request).toMatchObject({
      id: created.id,
      status: 'pending',
      student: { id: owner.user.id, displayName: 'Ada Lovelace' },
    });
    expect(
      await repositories.notifications.count({ userId: owner.user.id, type: 'tradein_under_review' }),
    ).toBe(0);

    const opened = await call('post', `/api/admin/trade-ins/${created.id}/open`, { user: admin });
    expect(opened.status).toBe(200);
    expect(opened.body.data.request).toMatchObject({
      id: created.id,
      status: 'under_review',
      student: { id: owner.user.id, displayName: 'Ada Lovelace' },
    });
    expect(opened.body.data.request.history.map((entry) => entry.status)).toEqual([
      'pending',
      'under_review',
    ]);
    expect(
      await repositories.notifications.count({ userId: owner.user.id, type: 'tradein_under_review' }),
    ).toBe(1);
    expect(
      await repositories.auditLog.count({ targetId: created.id, action: 'tradein.open' }),
    ).toBe(1);

    const unknown = await call('get', '/api/admin/trade-ins/missing', { user: admin });
    expect(unknown.status).toBe(404);
  });

  it('validates the assessment body and refuses approval before review starts', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);

    const beforeOpen = await call('post', `/api/admin/trade-ins/${created.id}/assess`, {
      user: admin,
      body: { assessedValuePence: 5000 },
    });
    expect(beforeOpen.status).toBe(409);
    expect(beforeOpen.body.error.code).toBe('invalid_transition');

    await openTradeIn(admin, created.id);
    for (const body of [{}, { assessedValuePence: 'fifty' }, { assessedValuePence: -100 }, { assessedValuePence: 12.5 }, { assessedValuePence: 250000 }]) {
      const res = await call('post', `/api/admin/trade-ins/${created.id}/assess`, { user: admin, body });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('validation_error');
      expect(res.body.error.details.map((detail) => detail.field)).toContain('assessedValuePence');
    }
  });

  it('approves with an assessed value, recomputes pricing from the stored part and refuses a second approval', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner, {
      fulfilment: 'postage',
      addressLine: '10 Downing Street',
      postcode: 'SW1A 2AA',
    });
    await openTradeIn(admin, created.id);

    const res = await call('post', `/api/admin/trade-ins/${created.id}/assess`, {
      user: admin,
      body: {
        assessedValuePence: 5000,
        notes: 'Battery health 86%.',
        payablePence: 1,
        appliedCreditPence: 12900,
        status: 'completed',
        partPricePence: 1,
      },
    });

    expect(res.status).toBe(200);
    const approved = res.body.data.request;
    expect(approved).toMatchObject({
      id: created.id,
      status: 'approved',
      estimatePence: 4100,
      valuation: {
        assessedValuePence: 5000,
        assessedBy: admin.user.id,
        assessedAt: NOW.toISOString(),
        notes: 'Battery health 86%.',
        rejectionReason: null,
      },
      pricing: {
        partPricePence: 12900,
        tradeInValuePence: 5000,
        appliedCreditPence: 5000,
        unusedCreditPence: 0,
        serviceFeePence: 0,
        postagePence: 349,
        payablePence: 8249,
        currency: 'GBP',
      },
      payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
    });
    expect(approved.history.map((entry) => entry.status)).toEqual(['pending', 'under_review', 'approved']);

    const again = await call('post', `/api/admin/trade-ins/${created.id}/assess`, {
      user: admin,
      body: { assessedValuePence: 9000 },
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('invalid_transition');
    expect((await repositories.tradeIns.findById(created.id)).valuation.assessedValuePence).toBe(5000);

    const audit = await repositories.auditLog.findMany({ targetId: created.id, action: 'tradein.assess' });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorId: admin.user.id, targetType: 'tradeIn' });
  });

  it('rejects with a required reason, notifies the student and freezes the request', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);

    const missing = await call('post', `/api/admin/trade-ins/${created.id}/reject`, {
      user: admin,
      body: { reason: 'no' },
    });
    expect(missing.status).toBe(422);
    expect(missing.body.error.details.map((detail) => detail.field)).toContain('reason');

    const res = await call('post', `/api/admin/trade-ins/${created.id}/reject`, {
      user: admin,
      body: { reason: 'The screen is cracked and the frame is bent.' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data.request).toMatchObject({
      status: 'rejected',
      valuation: {
        assessedValuePence: null,
        rejectionReason: 'The screen is cracked and the frame is bent.',
      },
    });
    const notification = await repositories.notifications.findOne({
      userId: owner.user.id,
      type: 'tradein_rejected',
    });
    expect(notification.body).toContain('cracked');

    const again = await call('post', `/api/admin/trade-ins/${created.id}/assess`, {
      user: admin,
      body: { assessedValuePence: 5000 },
    });
    expect(again.status).toBe(409);
    expect(await repositories.auditLog.count({ targetId: created.id, action: 'tradein.reject' })).toBe(1);
  });

  it('completes only a paid, approved request and refuses anything afterwards', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    await approveTradeIn(admin, created.id, 5000);

    const unpaid = await call('post', `/api/admin/trade-ins/${created.id}/complete`, { user: admin });
    expect(unpaid.status).toBe(409);
    expect(unpaid.body.error.code).toBe('payment_required');

    await repositories.tradeIns.update(created.id, {
      payment: { status: 'paid', provider: 'recorded', sessionId: 'cs_1', paidAt: NOW.toISOString() },
    });
    const completed = await call('post', `/api/admin/trade-ins/${created.id}/complete`, { user: admin });
    expect(completed.status).toBe(200);
    expect(completed.body.data.request.status).toBe('completed');
    expect(completed.body.data.request.history.map((entry) => entry.status)).toEqual([
      'pending',
      'under_review',
      'approved',
      'completed',
    ]);
    expect(
      await repositories.notifications.count({ userId: owner.user.id, type: 'tradein_completed' }),
    ).toBe(1);
    expect(await repositories.auditLog.count({ targetId: created.id, action: 'tradein.complete' })).toBe(1);

    const second = await call('post', `/api/admin/trade-ins/${created.id}/complete`, { user: admin });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('invalid_transition');
  });

  it('allows completion straight away when the assessed credit covers the whole part', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);
    await openTradeIn(admin, created.id);
    const approved = await approveTradeIn(admin, created.id, 12900);
    expect(approved.payment).toMatchObject({ status: 'paid', provider: 'none' });

    const completed = await call('post', `/api/admin/trade-ins/${created.id}/complete`, { user: admin });
    expect(completed.status).toBe(200);
    expect(completed.body.data.request.status).toBe('completed');
  });

  it('rejects completion for a request that was never approved', async () => {
    const owner = await registerUser();
    const admin = await registerAdmin();
    const created = await submitTradeIn(owner);

    const res = await call('post', `/api/admin/trade-ins/${created.id}/complete`, { user: admin });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('invalid_transition');
  });

  it('rejects admin mutations without CSRF and hides unknown ids', async () => {
    const admin = await registerAdmin();
    const noCsrf = await request(app)
      .post('/api/admin/trade-ins/missing/assess')
      .set('Cookie', [admin.csrf.pair, admin.session.pair].join('; '))
      .send({ assessedValuePence: 5000 });
    expect(noCsrf.status).toBe(403);

    const missing = await call('post', '/api/admin/trade-ins/missing/assess', {
      user: admin,
      body: { assessedValuePence: 5000 },
    });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('not_found');
  });
});

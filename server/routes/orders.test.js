import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { TINY_PNG } from '../images/test-fixtures.js';
import { createStripeProvider } from '../payments/stripe.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const PASSWORD = 'correct horse battery staple';

let tempDir;
let dataFile;
let uploadDir;

function makeFakeStripe() {
  return {
    checkout: {
      sessions: {
        create: vi.fn(async (params) => ({
          id: 'cs_test_fake',
          url: 'https://checkout.stripe.test/c/pay/cs_test_fake',
          params,
        })),
      },
    },
    webhooks: {
      constructEvent: vi.fn(),
    },
  };
}

function makeApp({ paymentProvider } = {}) {
  const repositories = createRepositories(createMemoryDatabase());
  const app = createApp({
    dataFile,
    now: () => NOW,
    rateLimit: false,
    repositories,
    uploadDir,
    allowedOrigins: ['http://localhost:5173'],
    publicBaseUrl: 'http://localhost:5173',
    ...(paymentProvider ? { paymentProvider } : {}),
  });
  return { app, repositories };
}

function setCookie(response, name) {
  const cookies = response.headers['set-cookie'] ?? [];
  const header = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!header) return null;
  const pair = header.split(';')[0];
  return { header, pair, value: decodeURIComponent(pair.slice(name.length + 1)) };
}

async function csrfFor(targetApp) {
  const res = await request(targetApp).get('/api/auth/me');
  const csrf = setCookie(res, 'reloop_csrf');
  return { pair: csrf.pair, token: csrf.value };
}

async function registerUser(targetApp, overrides = {}) {
  const csrf = await csrfFor(targetApp);
  const res = await request(targetApp)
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

function call(targetApp, method, route, { user, body, csrf, headers = {} } = {}) {
  const req = request(targetApp)[method](route);
  const cookies = [csrf?.pair, user?.csrf?.pair, user?.session?.pair].filter(Boolean).join('; ');
  const token = csrf?.token ?? user?.csrf?.token;
  if (cookies) req.set('Cookie', cookies);
  if (token && method !== 'get') req.set('X-CSRF-Token', token);
  for (const [key, value] of Object.entries(headers)) req.set(key, value);
  if (body !== undefined) req.send(body);
  return req;
}

async function uploadListingPhoto(targetApp, user) {
  const res = await request(targetApp)
    .post('/api/images')
    .set('Cookie', [user.csrf.pair, user.session.pair].join('; '))
    .set('X-CSRF-Token', user.csrf.token)
    .field('purpose', 'listing')
    .attach('image', TINY_PNG, { filename: 'part.png', contentType: 'image/png' });
  if (res.status !== 201) throw new Error(`upload failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.image;
}

async function createListing(targetApp, seller, overrides = {}) {
  const photo = await uploadListingPhoto(targetApp, seller);
  const res = await call(targetApp, 'post', '/api/market/listings', {
    user: seller,
    body: {
      title: 'iPhone 13 OLED screen assembly',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      pricePence: 8500,
      description: 'Genuine pull from a working phone, no dead pixels.',
      defects: 'Light scratches on the glass edge.',
      compatibility: 'iPhone 13 A2633',
      imageIds: [photo.id],
      ...overrides,
    },
  });
  if (res.status !== 201) throw new Error(`listing failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.listing;
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-orders-api-'));
  dataFile = path.join(tempDir, 'bookings.json');
  uploadDir = path.join(tempDir, 'uploads');
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('POST /api/orders in recorded mode', () => {
  it('creates an order with server totals and returns the recorded payment panel', async () => {
    const { app, repositories } = makeApp();
    const seller = await registerUser(app);
    const buyer = await registerUser(app, { email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListing(app, seller);

    const res = await call(app, 'post', '/api/orders', {
      user: buyer,
      body: {
        listingId: listing.id,
        fulfilment: 'postage',
        addressLine: '12 Gordon Square',
        postcode: 'WC1H 0PD',
        totalPence: 1,
        pricePence: 1,
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.payments).toEqual({ mode: 'recorded' });
    expect(res.body.data.checkoutUrl).toBeNull();
    expect(res.body.data.order).toMatchObject({
      listingId: listing.id,
      buyerId: buyer.user.id,
      sellerId: seller.user.id,
      status: 'pending_payment',
      amount: { itemPence: 8500, postagePence: 349, totalPence: 8849, currency: 'GBP' },
      payment: { provider: null, status: 'unpaid' },
      payout: { status: 'held', amountPence: 8500 },
    });

    const stored = await repositories.listings.findById(listing.id);
    expect(stored.status).toBe('reserved');
  });

  it('guards CSRF and authentication', async () => {
    const { app } = makeApp();
    const seller = await registerUser(app);
    const buyer = await registerUser(app, { email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListing(app, seller);

    const noCsrf = await call(app, 'post', '/api/orders', {
      user: { session: buyer.session },
      body: { listingId: listing.id, fulfilment: 'collection' },
    });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('csrf_failed');

    const csrf = await csrfFor(app);
    const signedOut = await call(app, 'post', '/api/orders', {
      csrf,
      body: { listingId: listing.id, fulfilment: 'collection' },
    });
    expect(signedOut.status).toBe(401);
    expect(signedOut.body.error.code).toBe('unauthenticated');
  });

  it('returns field details for validation errors and refuses own listings', async () => {
    const { app, repositories } = makeApp();
    const seller = await registerUser(app);
    const listing = await createListing(app, seller);

    const invalid = await call(app, 'post', '/api/orders', {
      user: seller,
      body: { listingId: listing.id, fulfilment: 'postage', addressLine: '', postcode: '' },
    });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('validation_error');
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'addressLine' }),
        expect.objectContaining({ field: 'postcode' }),
      ]),
    );

    const own = await call(app, 'post', '/api/orders', {
      user: seller,
      body: { listingId: listing.id, fulfilment: 'collection' },
    });
    expect(own.status).toBe(409);
    expect(own.body.error.code).toBe('own_listing');
    expect(await repositories.orders.count({})).toBe(0);
    expect((await repositories.listings.findById(listing.id)).status).toBe('active');

    const unknown = await call(app, 'post', '/api/orders', {
      user: seller,
      body: { listingId: 'nope', fulfilment: 'collection' },
    });
    expect(unknown.status).toBe(404);
  });
});

describe('order lifecycle routes in recorded mode', () => {
  it('lets buyer and seller read their orders, hides them from others, and completes a recorded payment', async () => {
    const { app, repositories } = makeApp();
    const seller = await registerUser(app);
    const buyer = await registerUser(app, { email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const other = await registerUser(app, { email: 'alan@turing.ac.uk', displayName: 'Alan Turing' });
    const admin = await registerUser(app, { email: 'admin@reloop.test', displayName: 'ReLoop Admin' });
    await repositories.users.update(admin.user.id, { role: 'admin' });
    const listing = await createListing(app, seller);
    const created = await call(app, 'post', '/api/orders', {
      user: buyer,
      body: { listingId: listing.id, fulfilment: 'collection' },
    });
    const order = created.body.data.order;

    const purchases = await call(app, 'get', '/api/orders?role=buyer', { user: buyer });
    expect(purchases.status).toBe(200);
    expect(purchases.body.data.orders.map((row) => row.id)).toEqual([order.id]);
    const sales = await call(app, 'get', '/api/orders?role=seller', { user: seller });
    expect(sales.body.data.orders.map((row) => row.id)).toEqual([order.id]);
    expect((await call(app, 'get', '/api/orders?role=seller', { user: buyer })).body.data.orders).toEqual([]);

    expect((await call(app, 'get', `/api/orders/${order.id}`, { user: buyer })).status).toBe(200);
    expect((await call(app, 'get', `/api/orders/${order.id}`, { user: seller })).status).toBe(200);
    expect((await call(app, 'get', `/api/orders/${order.id}`, { user: other })).status).toBe(404);
    expect((await call(app, 'get', '/api/orders/nope', { user: buyer })).status).toBe(404);

    const earlyConfirm = await call(app, 'post', `/api/orders/${order.id}/received`, { user: buyer });
    expect(earlyConfirm.status).toBe(409);
    expect(earlyConfirm.body.error.code).toBe('invalid_transition');

    const sellerConfirm = await call(app, 'post', `/api/orders/${order.id}/received`, { user: seller });
    expect(sellerConfirm.status).toBe(403);

    const studentMarkPaid = await call(app, 'post', `/api/admin/orders/${order.id}/mark-paid`, {
      user: buyer,
    });
    expect(studentMarkPaid.status).toBe(403);

    const signedOutAdmin = await call(app, 'get', '/api/admin/orders');
    expect(signedOutAdmin.status).toBe(401);

    const adminOrders = await call(app, 'get', '/api/admin/orders', { user: admin });
    expect(adminOrders.status).toBe(200);
    expect(adminOrders.body.data.orders[0]).toMatchObject({
      id: order.id,
      buyer: { id: buyer.user.id, email: 'grace@ucl.ac.uk' },
      seller: { id: seller.user.id, email: 'ada@ucl.ac.uk' },
    });

    const marked = await call(app, 'post', `/api/admin/orders/${order.id}/mark-paid`, {
      user: admin,
      body: { note: 'Cash paid on collection' },
    });
    expect(marked.status).toBe(200);
    expect(marked.body.data.order).toMatchObject({
      status: 'paid',
      payment: { provider: 'recorded', status: 'paid' },
    });
    const audit = await repositories.auditLog.findMany({ targetId: order.id });
    expect(audit.some((entry) => entry.action === 'order.paid')).toBe(true);

    const confirmed = await call(app, 'post', `/api/orders/${order.id}/received`, { user: buyer });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.order).toMatchObject({
      status: 'completed',
      payout: { status: 'released', amountPence: 8500 },
    });
    expect(
      (await repositories.payments.findMany({ subjectId: order.id, status: 'payout_released' })).length,
    ).toBe(1);

    const again = await call(app, 'post', `/api/orders/${order.id}/received`, { user: buyer });
    expect(again.status).toBe(409);
  });

  it('lets the buyer cancel an unpaid order and frees the listing', async () => {
    const { app, repositories } = makeApp();
    const seller = await registerUser(app);
    const buyer = await registerUser(app, { email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListing(app, seller);
    const created = await call(app, 'post', '/api/orders', {
      user: buyer,
      body: { listingId: listing.id, fulfilment: 'collection' },
    });
    const order = created.body.data.order;

    const noCsrf = await call(app, 'post', `/api/orders/${order.id}/cancel`, {
      user: { session: buyer.session },
    });
    expect(noCsrf.status).toBe(403);

    const sellerCancel = await call(app, 'post', `/api/orders/${order.id}/cancel`, { user: seller });
    expect(sellerCancel.status).toBe(403);

    const cancelled = await call(app, 'post', `/api/orders/${order.id}/cancel`, { user: buyer });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.order).toMatchObject({
      status: 'cancelled',
      payout: { status: 'void' },
    });
    expect((await repositories.listings.findById(listing.id)).status).toBe('active');

    const rebought = await call(app, 'post', '/api/orders', {
      user: buyer,
      body: { listingId: listing.id, fulfilment: 'collection' },
    });
    expect(rebought.status).toBe(201);
  });
});

describe('POST /api/orders in Stripe mode', () => {
  it('creates a Checkout Session for the server total and returns the redirect URL', async () => {
    const fakeStripe = makeFakeStripe();
    const paymentProvider = createStripeProvider({
      secretKey: 'sk_test_fake',
      webhookSecret: 'whsec_fake',
      stripeClient: fakeStripe,
    });
    const { app } = makeApp({ paymentProvider });
    const seller = await registerUser(app);
    const buyer = await registerUser(app, { email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListing(app, seller);

    const res = await call(app, 'post', '/api/orders', {
      user: buyer,
      body: {
        listingId: listing.id,
        fulfilment: 'postage',
        addressLine: '12 Gordon Square',
        postcode: 'WC1H 0PD',
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      payments: { mode: 'stripe' },
      checkoutUrl: 'https://checkout.stripe.test/c/pay/cs_test_fake',
      order: {
        status: 'pending_payment',
        payment: { provider: 'stripe', sessionId: 'cs_test_fake', status: 'unpaid' },
        amount: { totalPence: 8849 },
      },
    });

    expect(fakeStripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
    const [params] = fakeStripe.checkout.sessions.create.mock.calls[0];
    expect(params).toMatchObject({
      mode: 'payment',
      customer_email: 'grace@ucl.ac.uk',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'gbp',
            unit_amount: 8849,
          },
        },
      ],
      metadata: {
        subjectType: 'order',
        subjectId: res.body.data.order.id,
        reference: res.body.data.order.reference,
      },
    });
    expect(params.success_url).toContain('/account/purchases');
    expect(params.cancel_url).toContain(`/market/${listing.id}`);
    expect(fakeStripe.checkout.sessions.create.mock.calls[0][0]).not.toHaveProperty('amountPence');
  });

  it('releases the reservation when the payment provider fails', async () => {
    const fakeStripe = makeFakeStripe();
    fakeStripe.checkout.sessions.create.mockRejectedValueOnce(new Error('Stripe is down'));
    const paymentProvider = createStripeProvider({
      secretKey: 'sk_test_fake',
      webhookSecret: 'whsec_fake',
      stripeClient: fakeStripe,
    });
    const { app, repositories } = makeApp({ paymentProvider });
    const seller = await registerUser(app);
    const buyer = await registerUser(app, { email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    const listing = await createListing(app, seller);

    const res = await call(app, 'post', '/api/orders', {
      user: buyer,
      body: { listingId: listing.id, fulfilment: 'collection' },
    });

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    expect(JSON.stringify(res.body)).not.toContain('Stripe is down');
    expect((await repositories.listings.findById(listing.id)).status).toBe('active');
    expect(await repositories.orders.count({})).toBe(0);
  });
});

describe('recorded exchange checkout and admin mark-paid', () => {
  it('returns recorded payment mode for an approved exchange and lets an admin mark it paid', async () => {
    const { app, repositories } = makeApp();
    const user = await registerUser(app);
    const admin = await registerUser(app, { email: 'admin@reloop.test', displayName: 'ReLoop Admin' });
    await repositories.users.update(admin.user.id, { role: 'admin' });
    const part = await repositories.parts.insert({
      slug: 'iphone-13-oled-display',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      title: 'iPhone 13 OLED display assembly',
      condition: 'new',
      spec: '',
      pricePence: 12900,
      stock: 4,
      active: true,
      imageIds: [],
      featured: true,
      featuredOrder: 1,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    const requestDoc = await repositories.tradeIns.insert({
      reference: 'EX-AAAAAAAA',
      userId: user.user.id,
      partId: part._id,
      partSlug: part.slug,
      oldPart: {
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 11',
        condition: 'good',
        ageMonths: 18,
        specs: '',
        defects: 'Small scratch',
      },
      imageIds: [],
      contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '+44 7700 900123' },
      fulfilment: 'collection',
      address: null,
      estimatePence: 5200,
      valuation: {
        assessedValuePence: 5000,
        assessedBy: admin.user.id,
        assessedAt: NOW.toISOString(),
        notes: '',
        rejectionReason: null,
      },
      pricing: {
        partPricePence: 12900,
        tradeInValuePence: 5000,
        appliedCreditPence: 5000,
        unusedCreditPence: 0,
        serviceFeePence: 0,
        postagePence: 0,
        payablePence: 7900,
        currency: 'GBP',
      },
      status: 'approved',
      payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
      history: [],
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });

    const checkout = await call(app, 'post', `/api/exchange/requests/${requestDoc._id}/checkout`, {
      user,
    });
    expect(checkout.status).toBe(200);
    expect(checkout.body.data).toEqual({ payments: { mode: 'recorded' }, checkoutUrl: null });

    const studentMark = await call(app, 'post', `/api/admin/trade-ins/${requestDoc._id}/mark-paid`, {
      user,
    });
    expect(studentMark.status).toBe(403);

    const marked = await call(app, 'post', `/api/admin/trade-ins/${requestDoc._id}/mark-paid`, {
      user: admin,
    });
    expect(marked.status).toBe(200);
    expect(marked.body.data.request).toMatchObject({
      status: 'approved',
      payment: { status: 'paid', provider: 'recorded' },
    });
    const audit = await repositories.auditLog.findMany({ targetId: requestDoc._id });
    expect(audit.some((entry) => entry.action === 'tradein.paid')).toBe(true);
  });
});

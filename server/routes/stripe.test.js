import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { TINY_PNG } from '../images/test-fixtures.js';
import {
  createPaymentProviderFromEnv,
  createRecordedProvider,
  createStripeProvider,
} from '../payments/stripe.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();
const PASSWORD = 'correct horse battery staple';

let tempDir;
let dataFile;
let uploadDir;

function makeFakeStripe() {
  return {
    checkout: {
      sessions: {
        create: vi.fn(async () => ({
          id: 'cs_test_fake',
          url: 'https://checkout.stripe.test/c/pay/cs_test_fake',
        })),
      },
    },
    webhooks: {
      constructEvent: vi.fn(),
    },
  };
}

function makeApp({ fakeStripe = makeFakeStripe(), webhookSecret = 'whsec_fake' } = {}) {
  const repositories = createRepositories(createMemoryDatabase());
  const paymentProvider = createStripeProvider({
    secretKey: 'sk_test_fake',
    webhookSecret,
    stripeClient: fakeStripe,
  });
  const app = createApp({
    dataFile,
    now: () => NOW,
    rateLimit: false,
    repositories,
    uploadDir,
    allowedOrigins: ['http://localhost:5173'],
    publicBaseUrl: 'http://localhost:5173',
    paymentProvider,
  });
  return { app, repositories, fakeStripe };
}

function setCookie(response, name) {
  const cookies = response.headers['set-cookie'] ?? [];
  const header = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!header) return null;
  const pair = header.split(';')[0];
  return { header, pair, value: decodeURIComponent(pair.slice(name.length + 1)) };
}

async function csrfFor(app) {
  const res = await request(app).get('/api/auth/me');
  const csrf = setCookie(res, 'reloop_csrf');
  return { pair: csrf.pair, token: csrf.value };
}

async function registerUser(app, overrides = {}) {
  const csrf = await csrfFor(app);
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

function call(app, method, route, { user, body, csrf } = {}) {
  const req = request(app)[method](route);
  const cookies = [csrf?.pair, user?.csrf?.pair, user?.session?.pair].filter(Boolean).join('; ');
  const token = csrf?.token ?? user?.csrf?.token;
  if (cookies) req.set('Cookie', cookies);
  if (token && method !== 'get') req.set('X-CSRF-Token', token);
  if (body !== undefined) req.send(body);
  return req;
}

async function uploadListingPhoto(app, user) {
  const res = await request(app)
    .post('/api/images')
    .set('Cookie', [user.csrf.pair, user.session.pair].join('; '))
    .set('X-CSRF-Token', user.csrf.token)
    .field('purpose', 'listing')
    .attach('image', TINY_PNG, { filename: 'part.png', contentType: 'image/png' });
  if (res.status !== 201) throw new Error(`upload failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.image;
}

async function createListing(app, seller) {
  const photo = await uploadListingPhoto(app, seller);
  const res = await call(app, 'post', '/api/market/listings', {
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
    },
  });
  if (res.status !== 201) throw new Error(`listing failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.listing;
}

async function createStripeOrder(app) {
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
  if (res.status !== 201) throw new Error(`order failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { seller, buyer, listing, order: res.body.data.order };
}

async function insertApprovedTradeIn(repositories, overrides = {}) {
  return repositories.tradeIns.insert({
    reference: 'EX-BBBBBBBB',
    userId: 'user-tradein',
    partId: 'part-1',
    partSlug: 'iphone-13-oled-display',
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
    valuation: null,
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
    payment: { status: 'pending', provider: 'stripe', sessionId: 'cs_tradein', paidAt: null },
    history: [],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  });
}

function postWebhook(app, event, signature = 'sig_test') {
  const req = request(app).post('/api/stripe/webhook').set('Content-Type', 'application/json');
  if (signature !== null) req.set('Stripe-Signature', signature);
  return req.send(JSON.stringify(event));
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-stripe-api-'));
  dataFile = path.join(tempDir, 'bookings.json');
  uploadDir = path.join(tempDir, 'uploads');
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('POST /api/stripe/webhook', () => {
  it('verifies the raw body signature and marks the order paid once', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const { order, buyer, seller } = await createStripeOrder(app);
    const event = {
      id: 'evt_order_paid',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_fake',
          payment_intent: 'pi_123',
          amount_total: order.amount.totalPence,
          currency: 'gbp',
          metadata: {
            subjectType: 'order',
            subjectId: order.id,
            reference: order.reference,
          },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockReturnValue(event);

    const res = await postWebhook(app, event);

    expect(res.status).toBe(200);
    expect(res.body.data.received).toBe(true);
    expect(fakeStripe.webhooks.constructEvent).toHaveBeenCalledTimes(1);
    const [rawBody, signature, secret] = fakeStripe.webhooks.constructEvent.mock.calls[0];
    expect(Buffer.isBuffer(rawBody)).toBe(true);
    expect(rawBody.toString('utf8')).toBe(JSON.stringify(event));
    expect(signature).toBe('sig_test');
    expect(secret).toBe('whsec_fake');

    const stored = await repositories.orders.findById(order.id);
    expect(stored).toMatchObject({
      status: 'paid',
      payment: {
        provider: 'stripe',
        sessionId: 'cs_test_fake',
        paymentIntentId: 'pi_123',
        status: 'paid',
        paidAt: NOW_ISO,
      },
    });

    const ledger = await repositories.payments.findMany({ subjectId: order.id });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      subjectType: 'order',
      subjectId: order.id,
      provider: 'stripe',
      sessionId: 'cs_test_fake',
      eventId: 'evt_order_paid',
      amountPence: order.amount.totalPence,
      currency: 'GBP',
      status: 'paid',
    });

    expect(await repositories.webhookEvents.count({ eventId: 'evt_order_paid' })).toBe(1);
    expect(await repositories.notifications.count({ userId: buyer.user.id, type: 'order_paid' })).toBe(1);
    expect(await repositories.notifications.count({ userId: seller.user.id, type: 'order_sold' })).toBe(1);
  });

  it('treats a replayed event as a no-op', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const { order, buyer } = await createStripeOrder(app);
    const event = {
      id: 'evt_replay',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_fake',
          payment_intent: 'pi_123',
          amount_total: order.amount.totalPence,
          currency: 'gbp',
          metadata: { subjectType: 'order', subjectId: order.id, reference: order.reference },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockReturnValue(event);

    expect((await postWebhook(app, event)).status).toBe(200);
    const replay = await postWebhook(app, event);

    expect(replay.status).toBe(200);
    expect(replay.body.data.received).toBe(true);
    expect(replay.body.data.duplicate).toBe(true);
    expect(await repositories.payments.count({ subjectId: order.id })).toBe(1);
    expect(await repositories.notifications.count({ userId: buyer.user.id, type: 'order_paid' })).toBe(1);
    expect(await repositories.webhookEvents.count({ eventId: 'evt_replay' })).toBe(1);
  });

  it('rejects invalid or missing signatures without touching an order', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const { order } = await createStripeOrder(app);
    const event = {
      id: 'evt_bad_signature',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_fake',
          metadata: { subjectType: 'order', subjectId: order.id },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockImplementationOnce(() => {
      throw new Error('bad signature');
    });

    const bad = await postWebhook(app, event, 'wrong_signature');

    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_signature');
    expect(JSON.stringify(bad.body)).not.toContain('bad signature');
    expect((await repositories.orders.findById(order.id)).status).toBe('pending_payment');
    expect(await repositories.payments.count({})).toBe(0);
    expect(await repositories.webhookEvents.count({})).toBe(0);

    fakeStripe.webhooks.constructEvent.mockClear();
    const missing = await postWebhook(app, event, null);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('invalid_signature');
    expect(fakeStripe.webhooks.constructEvent).not.toHaveBeenCalled();
  });

  it('acknowledges unknown event types without changing any order or ledger', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const { order } = await createStripeOrder(app);
    fakeStripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_unknown',
      type: 'customer.created',
      data: { object: { id: 'cus_123' } },
    });

    const res = await postWebhook(app, { id: 'evt_unknown' });

    expect(res.status).toBe(200);
    expect(res.body.data.received).toBe(true);
    expect(res.body.data.handled).toBe(false);
    expect(await repositories.webhookEvents.count({ eventId: 'evt_unknown' })).toBe(1);
    expect((await repositories.orders.findById(order.id)).status).toBe('pending_payment');
    expect(await repositories.payments.count({})).toBe(0);
  });

  it('marks an approved exchange request paid from webhook metadata', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const user = await registerUser(app);
    const requestDoc = await repositories.tradeIns.insert({
      reference: 'EX-BBBBBBBB',
      userId: user.user.id,
      partId: 'part-1',
      partSlug: 'iphone-13-oled-display',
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
      valuation: null,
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
      payment: { status: 'pending', provider: 'stripe', sessionId: 'cs_tradein', paidAt: null },
      history: [],
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    const event = {
      id: 'evt_tradein_paid',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_tradein',
          payment_intent: 'pi_tradein',
          amount_total: requestDoc.pricing.payablePence,
          currency: 'gbp',
          metadata: {
            subjectType: 'tradeIn',
            subjectId: requestDoc._id,
            reference: requestDoc.reference,
          },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockReturnValue(event);

    const res = await postWebhook(app, event);

    expect(res.status).toBe(200);
    expect(res.body.data.handled).toBe(true);
    const stored = await repositories.tradeIns.findById(requestDoc._id);
    expect(stored).toMatchObject({
      status: 'approved',
      payment: {
        status: 'paid',
        provider: 'stripe',
        sessionId: 'cs_tradein',
        paidAt: NOW_ISO,
      },
    });
    expect(await repositories.notifications.count({ userId: user.user.id, type: 'tradein_paid' })).toBe(1);
  });

  it('does not apply unpaid or amount-mismatched exchange payments', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const requestDoc = await insertApprovedTradeIn(repositories);

    const unpaidEvent = {
      id: 'evt_tradein_unpaid',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_tradein',
          amount_total: requestDoc.pricing.payablePence,
          currency: 'gbp',
          payment_status: 'unpaid',
          metadata: { subjectType: 'tradeIn', subjectId: requestDoc._id },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockReturnValueOnce(unpaidEvent);
    const unpaid = await postWebhook(app, unpaidEvent);
    expect(unpaid.status).toBe(200);
    expect(unpaid.body.data.handled).toBe(false);

    const mismatchEvent = {
      id: 'evt_tradein_mismatch',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_tradein',
          amount_total: 100,
          currency: 'gbp',
          payment_status: 'paid',
          metadata: { subjectType: 'tradeIn', subjectId: requestDoc._id },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockReturnValueOnce(mismatchEvent);
    const mismatch = await postWebhook(app, mismatchEvent);
    expect(mismatch.status).toBe(200);
    expect(mismatch.body.data.handled).toBe(false);

    const stored = await repositories.tradeIns.findById(requestDoc._id);
    expect(stored.payment.status).toBe('pending');
    expect(await repositories.payments.count({ subjectId: requestDoc._id })).toBe(0);
    expect(
      await repositories.notifications.count({
        userId: requestDoc.userId,
        type: 'tradein_paid',
      }),
    ).toBe(0);
  });

  it('releases an expired exchange checkout so the student can retry payment', async () => {
    const { app, repositories, fakeStripe } = makeApp();
    const requestDoc = await insertApprovedTradeIn(repositories);
    const event = {
      id: 'evt_tradein_expired',
      type: 'checkout.session.expired',
      data: {
        object: {
          id: 'cs_tradein',
          metadata: { subjectType: 'tradeIn', subjectId: requestDoc._id },
        },
      },
    };
    fakeStripe.webhooks.constructEvent.mockReturnValueOnce(event);

    const res = await postWebhook(app, event);

    expect(res.status).toBe(200);
    expect(res.body.data.handled).toBe(true);
    const stored = await repositories.tradeIns.findById(requestDoc._id);
    expect(stored.payment).toEqual({
      status: 'unpaid',
      provider: null,
      sessionId: null,
      paidAt: null,
    });
  });
});

describe('payment provider selection', () => {
  it('falls back to recorded mode when STRIPE_SECRET_KEY is absent', () => {
    const provider = createPaymentProviderFromEnv({ env: {} });

    expect(provider.mode).toBe('recorded');
    expect(createRecordedProvider().mode).toBe('recorded');
  });

  it('uses Stripe when STRIPE_SECRET_KEY is configured', () => {
    const provider = createPaymentProviderFromEnv({
      env: {
        STRIPE_SECRET_KEY: 'sk_test_fake',
        STRIPE_WEBHOOK_SECRET: 'whsec_fake',
        PUBLIC_BASE_URL: 'https://reloop.example',
      },
    });

    expect(provider.mode).toBe('stripe');
  });
});

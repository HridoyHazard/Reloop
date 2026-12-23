import { beforeEach, describe, expect, it } from 'vitest';
import { calculateOrderTotal, MARKETPLACE_POSTAGE_PENCE } from '../../shared/marketplace-pricing.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { OrderError, createOrderService, toPublicOrder } from './orders.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();

const SELLER = {
  _id: 'seller-1',
  role: 'student',
  status: 'active',
  displayName: 'Ada Lovelace',
  email: 'ada@ucl.ac.uk',
  passwordHash: 'secret-hash',
  studentStatus: 'verified',
  createdAt: '2026-01-01T00:00:00.000Z',
};
const BUYER = {
  _id: 'buyer-1',
  role: 'student',
  status: 'active',
  displayName: 'Grace Hopper',
  email: 'grace@ucl.ac.uk',
  passwordHash: 'buyer-hash',
  studentStatus: 'verified',
  createdAt: '2026-02-01T00:00:00.000Z',
};
const OTHER = {
  _id: 'other-1',
  role: 'student',
  status: 'active',
  displayName: 'Alan Turing',
  email: 'alan@ucl.ac.uk',
  passwordHash: 'other-hash',
  studentStatus: 'pending-id-check',
  createdAt: '2026-03-01T00:00:00.000Z',
};
const ADMIN = { _id: 'admin-1', role: 'admin', status: 'active', displayName: 'ReLoop Admin' };

let repositories;
let service;
let clock;
let listing;

function advance(ms) {
  clock = new Date(clock.getTime() + ms);
}

async function insertListing(overrides = {}) {
  return repositories.listings.insert({
    sellerId: SELLER._id,
    title: 'iPhone 13 OLED screen assembly',
    description: 'Genuine pull from a working phone, no dead pixels.',
    defects: 'Light scratches on the glass edge.',
    compatibility: 'iPhone 13 A2633',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 13',
    condition: 'good',
    pricePence: 8500,
    imageIds: ['img-1'],
    status: 'active',
    moderation: { state: 'none', reason: null, by: null, at: null },
    views: 0,
    publishedAt: NOW_ISO,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
    ...overrides,
  });
}

async function createOrder(overrides = {}, buyerId = BUYER._id) {
  const order = await service.createOrder({
    buyerId,
    input: {
      listingId: listing._id,
      fulfilment: 'collection',
      addressLine: '',
      postcode: '',
      ...overrides,
    },
  });
  advance(1000);
  return order;
}

async function expectOrderError(promise, status, code) {
  const error = await promise.then(
    () => null,
    (reason) => reason,
  );
  expect(error).toBeInstanceOf(OrderError);
  expect(error).toMatchObject({ status, code });
  return error;
}

beforeEach(async () => {
  repositories = createRepositories(createMemoryDatabase());
  clock = NOW;
  service = createOrderService({ repositories, now: () => clock });
  await repositories.users.insert({ ...SELLER });
  await repositories.users.insert({ ...BUYER });
  await repositories.users.insert({ ...OTHER });
  await repositories.users.insert({ ...ADMIN });
  listing = await insertListing();
});

describe('createOrder', () => {
  it('recomputes the total from the stored listing and reserves it atomically', async () => {
    const order = await service.createOrder({
      buyerId: BUYER._id,
      input: {
        listingId: listing._id,
        fulfilment: 'postage',
        addressLine: ' 12 Gordon Square ',
        postcode: 'wc1h 0pd',
        pricePence: 1,
        totalPence: 1,
        itemPence: 1,
        sellerId: OTHER._id,
        status: 'paid',
      },
    });

    expect(order).toMatchObject({
      id: expect.any(String),
      reference: expect.stringMatching(/^OR-[0-9A-F]{8}$/),
      listingId: listing._id,
      buyerId: BUYER._id,
      sellerId: SELLER._id,
      item: {
        title: listing.title,
        pricePence: 8500,
        condition: 'good',
        imageId: 'img-1',
      },
      amount: {
        itemPence: 8500,
        postagePence: MARKETPLACE_POSTAGE_PENCE,
        totalPence: 8500 + MARKETPLACE_POSTAGE_PENCE,
        currency: 'GBP',
      },
      fulfilment: 'postage',
      address: { addressLine: '12 Gordon Square', postcode: 'WC1H 0PD' },
      status: 'pending_payment',
      payment: {
        provider: null,
        sessionId: null,
        paymentIntentId: null,
        status: 'unpaid',
        paidAt: null,
      },
      payout: { status: 'held', amountPence: 8500, releasedAt: null },
      history: [
        {
          status: 'pending_payment',
          at: NOW_ISO,
          by: BUYER._id,
          note: 'Order created',
        },
      ],
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(order).not.toHaveProperty('_id');
    expect(calculateOrderTotal({ itemPence: order.item.pricePence, fulfilment: 'postage' })).toEqual({
      itemPence: 8500,
      postagePence: 349,
      totalPence: 8849,
      currency: 'GBP',
    });

    const storedListing = await repositories.listings.findById(listing._id);
    expect(storedListing.status).toBe('reserved');
    expect(storedListing.updatedAt).toBe(NOW_ISO);
    expect(toPublicOrder(await repositories.orders.findById(order.id))).toEqual(order);
  });

  it('needs no address for collection and charges no postage', async () => {
    const order = await createOrder();
    expect(order.fulfilment).toBe('collection');
    expect(order.address).toBeNull();
    expect(order.amount).toEqual({
      itemPence: 8500,
      postagePence: 0,
      totalPence: 8500,
      currency: 'GBP',
    });
  });

  it('requires an address for postage', async () => {
    const missing = await expectOrderError(
      service.createOrder({
        buyerId: BUYER._id,
        input: { listingId: listing._id, fulfilment: 'postage', addressLine: '', postcode: '' },
      }),
      422,
      'validation_error',
    );
    expect(missing.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'addressLine' }),
        expect.objectContaining({ field: 'postcode' }),
      ]),
    );
    expect((await repositories.listings.findById(listing._id)).status).toBe('active');
    expect(await repositories.orders.count({})).toBe(0);
  });

  it('rejects invalid input, unknown listings and the seller buying their own listing', async () => {
    const invalid = await expectOrderError(
      service.createOrder({
        buyerId: BUYER._id,
        input: { listingId: listing._id, fulfilment: 'drone' },
      }),
      422,
      'validation_error',
    );
    expect(invalid.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'fulfilment' })]),
    );

    await expectOrderError(
      service.createOrder({
        buyerId: BUYER._id,
        input: { listingId: 'nope', fulfilment: 'collection' },
      }),
      404,
      'not_found',
    );

    await expectOrderError(
      service.createOrder({
        buyerId: SELLER._id,
        input: { listingId: listing._id, fulfilment: 'collection' },
      }),
      409,
      'own_listing',
    );
    expect((await repositories.listings.findById(listing._id)).status).toBe('active');
  });

  it('refuses listings that are not active', async () => {
    for (const status of ['sold', 'reserved', 'removed', 'draft']) {
      const hidden = await insertListing({ status, title: `Hidden ${status}` });
      await expectOrderError(
        service.createOrder({
          buyerId: BUYER._id,
          input: { listingId: hidden._id, fulfilment: 'collection' },
        }),
        409,
        'invalid_transition',
      );
    }
  });

  it('reserves a listing only once when two buyers race', async () => {
    const [first, second] = await Promise.allSettled([
      service.createOrder({
        buyerId: BUYER._id,
        input: { listingId: listing._id, fulfilment: 'collection' },
      }),
      service.createOrder({
        buyerId: OTHER._id,
        input: { listingId: listing._id, fulfilment: 'collection' },
      }),
    ]);

    const fulfilled = [first, second].filter((result) => result.status === 'fulfilled');
    const rejected = [first, second].filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(OrderError);
    expect(rejected[0].reason).toMatchObject({ status: 409, code: 'invalid_transition' });
    expect(await repositories.orders.count({})).toBe(1);
    expect((await repositories.listings.findById(listing._id)).status).toBe('reserved');
  });
});

describe('checkout session attachment', () => {
  it('records the provider session on the order without changing totals', async () => {
    const order = await createOrder();
    const updated = await service.attachCheckoutSession({
      id: order.id,
      provider: 'stripe',
      sessionId: 'cs_test_123',
      totalPence: 1,
    });

    expect(updated).toMatchObject({
      id: order.id,
      status: 'pending_payment',
      amount: order.amount,
      payment: {
        provider: 'stripe',
        sessionId: 'cs_test_123',
        paymentIntentId: null,
        status: 'unpaid',
        paidAt: null,
      },
    });
    expect(updated.payment).not.toHaveProperty('totalPence');
    await expectOrderError(
      service.attachCheckoutSession({
        id: 'nope',
        provider: 'stripe',
        sessionId: 'cs_test_123',
      }),
      404,
      'not_found',
    );
  });
});

describe('markPaid', () => {
  it('moves pending_payment to paid, writes the payment ledger and notifies both sides', async () => {
    const order = await createOrder();
    advance(2000);
    const paidAt = clock.toISOString();
    const paid = await service.markPaid({
      id: order.id,
      provider: 'stripe',
      sessionId: 'cs_test_123',
      paymentIntentId: 'pi_123',
      eventId: 'evt_123',
    });

    expect(paid).toMatchObject({
      id: order.id,
      status: 'paid',
      amount: order.amount,
      payment: {
        provider: 'stripe',
        sessionId: 'cs_test_123',
        paymentIntentId: 'pi_123',
        status: 'paid',
        paidAt,
      },
      payout: { status: 'held', amountPence: 8500, releasedAt: null },
      updatedAt: paidAt,
    });
    expect(paid.history.map((entry) => entry.status)).toEqual(['pending_payment', 'paid']);

    const ledger = await repositories.payments.findMany({ subjectId: order.id });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      subjectType: 'order',
      subjectId: order.id,
      provider: 'stripe',
      sessionId: 'cs_test_123',
      eventId: 'evt_123',
      amountPence: 8500,
      currency: 'GBP',
      status: 'paid',
      createdAt: paidAt,
    });

    const buyerNotifications = await repositories.notifications.findMany({ userId: BUYER._id });
    expect(buyerNotifications).toHaveLength(1);
    expect(buyerNotifications[0]).toMatchObject({
      type: 'order_paid',
      title: 'Payment received',
      link: '/account/purchases',
      readAt: null,
    });
    const sellerNotifications = await repositories.notifications.findMany({ userId: SELLER._id });
    expect(sellerNotifications).toHaveLength(1);
    expect(sellerNotifications[0]).toMatchObject({
      type: 'order_sold',
      title: 'Your part has been paid for',
      link: '/account/sales',
      readAt: null,
    });
    expect(sellerNotifications[0].body).toContain(order.reference);
  });

  it('is idempotent when the same order is marked paid twice', async () => {
    const order = await createOrder();
    const first = await service.markPaid({
      id: order.id,
      provider: 'stripe',
      sessionId: 'cs_test_123',
      paymentIntentId: 'pi_123',
      eventId: 'evt_123',
    });
    advance(5000);
    const second = await service.markPaid({
      id: order.id,
      provider: 'stripe',
      sessionId: 'cs_test_123',
      paymentIntentId: 'pi_123',
      eventId: 'evt_123',
    });

    expect(second).toEqual(first);
    expect(await repositories.payments.count({ subjectId: order.id })).toBe(1);
    expect(await repositories.notifications.count({ userId: BUYER._id })).toBe(1);
  });

  it('rejects paying cancelled orders and unknown orders', async () => {
    const order = await createOrder();
    await service.cancel({ id: order.id, actor: BUYER });
    await expectOrderError(
      service.markPaid({ id: order.id, provider: 'stripe', sessionId: 'cs_1' }),
      409,
      'invalid_transition',
    );
    await expectOrderError(
      service.markPaid({ id: 'nope', provider: 'stripe', sessionId: 'cs_1' }),
      404,
      'not_found',
    );
    expect(await repositories.payments.count({ subjectId: order.id })).toBe(0);
  });
});

describe('confirmReceipt', () => {
  it('completes the order for the buyer, releases the payout and writes ledger entries', async () => {
    const order = await createOrder({ fulfilment: 'postage', addressLine: '12 Gordon Square', postcode: 'WC1H 0PD' });
    await service.markPaid({ id: order.id, provider: 'stripe', sessionId: 'cs_test_123', paymentIntentId: 'pi_123' });
    advance(3000);
    const confirmedAt = clock.toISOString();

    const completed = await service.confirmReceipt({ id: order.id, actor: BUYER });
    expect(completed).toMatchObject({
      id: order.id,
      status: 'completed',
      payout: { status: 'released', amountPence: 8500, releasedAt: confirmedAt },
      updatedAt: confirmedAt,
    });
    expect(completed.history.map((entry) => entry.status)).toEqual([
      'pending_payment',
      'paid',
      'received',
      'completed',
    ]);
    expect(completed.history[2]).toMatchObject({ status: 'received', by: BUYER._id, at: confirmedAt });
    expect(completed.history[3]).toMatchObject({ status: 'completed', by: BUYER._id, at: confirmedAt });

    const ledger = await repositories.payments.findMany({ subjectId: order.id }, { sort: { createdAt: 1 } });
    expect(ledger).toHaveLength(2);
    expect(ledger[1]).toMatchObject({
      subjectType: 'order',
      subjectId: order.id,
      provider: 'stripe',
      amountPence: 8500,
      currency: 'GBP',
      status: 'payout_released',
      createdAt: confirmedAt,
    });

    const sellerNotifications = await repositories.notifications.findMany({
      userId: SELLER._id,
      type: 'payout_released',
    });
    expect(sellerNotifications).toHaveLength(1);
    expect(sellerNotifications[0]).toMatchObject({
      title: 'Payout released',
      link: '/account/sales',
    });
    expect(sellerNotifications[0].body).toContain(order.reference);

    const buyerNotifications = await repositories.notifications.findMany({
      userId: BUYER._id,
      type: 'order_completed',
    });
    expect(buyerNotifications).toHaveLength(1);
    expect(buyerNotifications[0]).toMatchObject({
      title: 'Order complete',
      link: '/account/purchases',
    });
  });

  it('is buyer-only and hides orders from unrelated users', async () => {
    const order = await createOrder();
    await service.markPaid({ id: order.id, provider: 'stripe', sessionId: 'cs_test_123' });

    await expectOrderError(
      service.confirmReceipt({ id: order.id, actor: SELLER }),
      403,
      'forbidden',
    );
    await expectOrderError(
      service.confirmReceipt({ id: order.id, actor: OTHER }),
      404,
      'not_found',
    );
    await expectOrderError(service.confirmReceipt({ id: 'nope', actor: BUYER }), 404, 'not_found');
    expect((await repositories.orders.findById(order.id)).status).toBe('paid');
  });

  it('refuses unpaid orders and second confirmations', async () => {
    const order = await createOrder();
    await expectOrderError(
      service.confirmReceipt({ id: order.id, actor: BUYER }),
      409,
      'invalid_transition',
    );

    await service.markPaid({ id: order.id, provider: 'stripe', sessionId: 'cs_test_123' });
    await service.confirmReceipt({ id: order.id, actor: BUYER });
    await expectOrderError(
      service.confirmReceipt({ id: order.id, actor: BUYER }),
      409,
      'invalid_transition',
    );
    expect(await repositories.payments.count({ subjectId: order.id, status: 'payout_released' })).toBe(1);
  });
});

describe('cancel', () => {
  it('cancels an unpaid order for the buyer and releases the listing', async () => {
    const order = await createOrder();
    advance(1000);
    const cancelled = await service.cancel({ id: order.id, actor: BUYER });

    expect(cancelled).toMatchObject({
      id: order.id,
      status: 'cancelled',
      payout: { status: 'void', amountPence: 8500, releasedAt: null },
    });
    expect(cancelled.history.map((entry) => entry.status)).toEqual(['pending_payment', 'cancelled']);

    const released = await repositories.listings.findById(listing._id);
    expect(released.status).toBe('active');
    expect(await repositories.orders.count({})).toBe(1);
  });

  it('cannot be cancelled by the seller, by unrelated users, or after payment', async () => {
    const order = await createOrder();
    await expectOrderError(service.cancel({ id: order.id, actor: SELLER }), 403, 'forbidden');
    await expectOrderError(service.cancel({ id: order.id, actor: OTHER }), 404, 'not_found');
    await expectOrderError(service.cancel({ id: 'nope', actor: BUYER }), 404, 'not_found');

    await service.markPaid({ id: order.id, provider: 'stripe', sessionId: 'cs_test_123' });
    await expectOrderError(service.cancel({ id: order.id, actor: BUYER }), 409, 'invalid_transition');
    expect((await repositories.listings.findById(listing._id)).status).toBe('reserved');
  });
});

describe('ownership and listing orders', () => {
  it('lets buyers and sellers read their own orders only', async () => {
    const order = await createOrder();
    await insertListing({ sellerId: SELLER._id, title: 'Sold already', status: 'sold' });

    expect((await service.getForUser({ id: order.id, actor: BUYER })).id).toBe(order.id);
    expect((await service.getForUser({ id: order.id, actor: SELLER })).id).toBe(order.id);
    await expectOrderError(service.getForUser({ id: order.id, actor: OTHER }), 404, 'not_found');
    await expectOrderError(service.getForUser({ id: 'nope', actor: BUYER }), 404, 'not_found');

    const purchases = await service.listForUser({ actor: BUYER, role: 'buyer' });
    expect(purchases.map((row) => row.id)).toEqual([order.id]);

    const sales = await service.listForUser({ actor: SELLER, role: 'seller' });
    expect(sales.map((row) => row.id)).toEqual([order.id]);

    expect(await service.listForUser({ actor: OTHER, role: 'buyer' })).toEqual([]);
    expect(await service.listForUser({ actor: OTHER, role: 'seller' })).toEqual([]);
    expect(await service.listForUser({ actor: SELLER, role: 'buyer' })).toEqual([]);
  });

  it('lists every order for admins with buyer and seller summaries', async () => {
    const first = await createOrder();
    advance(2000);
    const secondListing = await insertListing({ title: 'MacBook Air M1 battery', pricePence: 4500 });
    listing = secondListing;
    const second = await createOrder();

    await expectOrderError(service.listAdmin({ actor: BUYER }), 403, 'forbidden');

    const rows = await service.listAdmin({ actor: ADMIN });
    expect(rows.map((row) => row.id)).toEqual([second.id, first.id]);
    expect(rows[0]).toMatchObject({
      id: second.id,
      buyer: { id: BUYER._id, displayName: 'Grace Hopper', email: 'grace@ucl.ac.uk' },
      seller: { id: SELLER._id, displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk' },
    });

    const filtered = await service.listAdmin({ actor: ADMIN, status: 'pending_payment' });
    expect(filtered).toHaveLength(2);
    expect(await service.listAdmin({ actor: ADMIN, status: 'paid' })).toEqual([]);
  });
});

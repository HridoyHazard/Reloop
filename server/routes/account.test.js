import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';

const NOW = new Date('2026-12-24T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();
const PASSWORD = 'correct horse battery staple';

let tempDir;
let dataFile;
let uploadDir;
let repositories;
let app;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-account-api-'));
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

function call(method, route, { user, body, csrf } = {}) {
  const req = request(app)[method](route);
  const cookies = [csrf?.pair, user?.csrf?.pair, user?.session?.pair].filter(Boolean).join('; ');
  const token = csrf?.token ?? user?.csrf?.token;
  if (cookies) req.set('Cookie', cookies);
  if (token && method !== 'get') req.set('X-CSRF-Token', token);
  if (body !== undefined) req.send(body);
  return req;
}

async function seedUserData(userId, otherUserId) {
  const listing = await repositories.listings.insert({
    sellerId: userId,
    title: 'iPhone 13 screen',
    description: 'A working screen.',
    defects: 'Light scratches.',
    compatibility: 'iPhone 13',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 13',
    condition: 'good',
    pricePence: 5000,
    imageIds: ['img-1'],
    status: 'active',
    moderation: { state: 'none', reason: null, by: null, at: null },
    views: 0,
    publishedAt: NOW_ISO,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  });
  await repositories.listings.insert({
    sellerId: userId,
    title: 'Old battery',
    description: 'A used battery.',
    defects: 'Swollen.',
    compatibility: '',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 12',
    condition: 'for-parts',
    pricePence: 1000,
    imageIds: ['img-2'],
    status: 'removed',
    moderation: { state: 'removed', reason: 'Removed', by: userId, at: NOW_ISO },
    views: 0,
    publishedAt: NOW_ISO,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  });
  await repositories.tradeIns.insert({
    reference: 'EX-AAAA1111',
    userId,
    partId: 'part-1',
    partSlug: 'iphone-13-oled-display',
    oldPart: { category: 'phone', brand: 'Apple', model: 'iPhone 11', condition: 'good', ageMonths: 24 },
    imageIds: ['img-3'],
    contact: { name: 'Ada', email: 'ada@ucl.ac.uk', phone: '07700900123' },
    fulfilment: 'collection',
    address: null,
    estimatePence: 4100,
    valuation: null,
    pricing: { partPricePence: 12900, appliedCreditPence: 0, serviceFeePence: 0, postagePence: 0, payablePence: 12900, currency: 'GBP', unusedCreditPence: 0 },
    status: 'pending',
    payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
    history: [],
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: NOW_ISO,
  });
  await repositories.tradeIns.insert({
    reference: 'EX-BBBB2222',
    userId,
    partId: 'part-1',
    partSlug: 'iphone-13-oled-display',
    oldPart: { category: 'phone', brand: 'Apple', model: 'iPhone 12', condition: 'fair', ageMonths: 36 },
    imageIds: ['img-4'],
    contact: { name: 'Ada', email: 'ada@ucl.ac.uk', phone: '07700900123' },
    fulfilment: 'postage',
    address: { addressLine: '1 Test Street', postcode: 'E1 1AA' },
    estimatePence: 2000,
    valuation: null,
    pricing: { partPricePence: 12900, appliedCreditPence: 2000, serviceFeePence: 0, postagePence: 349, payablePence: 11249, currency: 'GBP', unusedCreditPence: 0 },
    status: 'completed',
    payment: { status: 'paid', provider: 'recorded', sessionId: null, paidAt: NOW_ISO },
    history: [],
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: NOW_ISO,
  });

  const purchase = await repositories.orders.insert({
    reference: 'OR-BUYER111',
    listingId: listing._id,
    buyerId: userId,
    sellerId: otherUserId,
    item: { title: 'Spare part', pricePence: 5000, condition: 'good', imageId: 'img-5' },
    amount: { itemPence: 5000, postagePence: 0, totalPence: 5000, currency: 'GBP' },
    fulfilment: 'collection',
    address: null,
    status: 'completed',
    payment: { provider: 'recorded', sessionId: null, paymentIntentId: null, status: 'paid', paidAt: NOW_ISO },
    payout: { status: 'released', amountPence: 5000, releasedAt: NOW_ISO },
    history: [],
    createdAt: '2026-12-22T10:00:00.000Z',
    updatedAt: NOW_ISO,
  });
  const sale = await repositories.orders.insert({
    reference: 'OR-SELLER11',
    listingId: listing._id,
    buyerId: otherUserId,
    sellerId: userId,
    item: { title: 'iPhone 13 screen', pricePence: 5000, condition: 'good', imageId: 'img-1' },
    amount: { itemPence: 5000, postagePence: 349, totalPence: 5349, currency: 'GBP' },
    fulfilment: 'postage',
    address: { addressLine: '2 Other Road', postcode: 'E2 2BB' },
    status: 'paid',
    payment: { provider: 'stripe', sessionId: 'cs_1', paymentIntentId: 'pi_1', status: 'paid', paidAt: NOW_ISO },
    payout: { status: 'held', amountPence: 5000, releasedAt: null },
    history: [],
    createdAt: '2026-12-23T10:00:00.000Z',
    updatedAt: NOW_ISO,
  });
  const otherOrder = await repositories.orders.insert({
    reference: 'OR-OTHER111',
    listingId: listing._id,
    buyerId: otherUserId,
    sellerId: otherUserId,
    item: { title: 'Other', pricePence: 1000, condition: 'fair', imageId: null },
    amount: { itemPence: 1000, postagePence: 0, totalPence: 1000, currency: 'GBP' },
    fulfilment: 'collection',
    address: null,
    status: 'completed',
    payment: { provider: 'recorded', sessionId: null, paymentIntentId: null, status: 'paid', paidAt: NOW_ISO },
    payout: { status: 'released', amountPence: 1000, releasedAt: NOW_ISO },
    history: [],
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: NOW_ISO,
  });

  await repositories.notifications.insertMany([
    { userId, type: 'order_paid', title: 'Unread', body: 'Unread body', link: '/account/purchases', readAt: null, createdAt: '2026-12-23T09:00:00.000Z' },
    { userId, type: 'order_completed', title: 'Read', body: 'Read body', link: '/account/purchases', readAt: NOW_ISO, createdAt: '2026-12-22T09:00:00.000Z' },
    { userId: otherUserId, type: 'order_paid', title: 'Other', body: 'Not yours', link: null, readAt: null, createdAt: NOW_ISO },
  ]);

  await repositories.payments.insertMany([
    { subjectType: 'order', subjectId: purchase._id, provider: 'recorded', sessionId: null, eventId: null, amountPence: 5000, currency: 'GBP', status: 'paid', createdAt: '2026-12-22T10:00:00.000Z' },
    { subjectType: 'order', subjectId: sale._id, provider: 'stripe', sessionId: 'cs_1', eventId: 'evt_1', amountPence: 5349, currency: 'GBP', status: 'paid', createdAt: '2026-12-23T10:00:00.000Z' },
    { subjectType: 'other', subjectId: otherOrder._id, provider: 'recorded', sessionId: null, eventId: null, amountPence: 1000, currency: 'GBP', status: 'paid', createdAt: '2026-12-18T10:00:00.000Z' },
  ]);

  return { listing, purchase, sale, otherOrder };
}

describe('account API', () => {
  it('requires a session for summary and payments', async () => {
    const summary = await call('get', '/api/account/summary');
    expect(summary.status).toBe(401);
    const payments = await call('get', '/api/account/payments');
    expect(payments.status).toBe(401);
  });

  it('returns zero counts for a brand new account', async () => {
    const user = await registerUser();
    const res = await call('get', '/api/account/summary', { user });
    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({
      exchanges: 0,
      activeListings: 0,
      purchases: 0,
      sales: 0,
      unreadNotifications: 0,
      history: 0,
      payments: 0,
    });
  });

  it('counts only the signed-in user’s records and lists only their payment ledger entries', async () => {
    const owner = await registerUser();
    const other = await registerUser({ email: 'grace@ucl.ac.uk', displayName: 'Grace Hopper' });
    await seedUserData(owner.user.id, other.user.id);

    const summaryRes = await call('get', '/api/account/summary', { user: owner });
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary).toEqual({
      exchanges: 2,
      history: 1,
      activeListings: 1,
      purchases: 1,
      sales: 1,
      unreadNotifications: 1,
      payments: 2,
    });

    const paymentsRes = await call('get', '/api/account/payments', { user: owner });
    expect(paymentsRes.status).toBe(200);
    const payments = paymentsRes.body.data.payments;
    expect(payments).toHaveLength(2);
    expect(payments.map((entry) => entry.subjectType)).toEqual(['order', 'order']);
    expect(payments[0]).toMatchObject({
      provider: 'stripe',
      sessionId: 'cs_1',
      eventId: 'evt_1',
      amountPence: 5349,
      currency: 'GBP',
      status: 'paid',
    });
    expect(payments[0]).not.toHaveProperty('_id');
    expect(payments[1].amountPence).toBe(5000);
  });
});

describe('admin user management API', () => {
  it('lists users without password hashes and suspends or restores a student account', async () => {
    const admin = await registerAdmin();
    const student = await registerUser({ email: 'student@ucl.ac.uk', displayName: 'Student One' });

    const forbidden = await call('get', '/api/admin/users', { user: student });
    expect(forbidden.status).toBe(403);

    const list = await call('get', '/api/admin/users', { user: admin });
    expect(list.status).toBe(200);
    expect(list.body.data.users).toHaveLength(2);
    const publicStudent = list.body.data.users.find((user) => user.id === student.user.id);
    expect(publicStudent).toMatchObject({
      email: 'student@ucl.ac.uk',
      displayName: 'Student One',
      role: 'student',
      status: 'active',
    });
    expect(publicStudent).not.toHaveProperty('passwordHash');

    const suspended = await call('post', `/api/admin/users/${student.user.id}/suspend`, {
      user: admin,
    });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.user.status).toBe('suspended');
    expect(await repositories.sessions.count({ userId: student.user.id })).toBe(0);

    const blocked = await call('get', '/api/account/summary', { user: student });
    expect(blocked.status).toBe(401);

    const restored = await call('post', `/api/admin/users/${student.user.id}/restore`, {
      user: admin,
    });
    expect(restored.status).toBe(200);
    expect(restored.body.data.user.status).toBe('active');

    const auditEntries = await repositories.auditLog.findMany({});
    expect(auditEntries.map((entry) => entry.action)).toEqual(['user.suspend', 'user.restore']);
  });

  it('refuses to suspend admin accounts or the caller’s own account', async () => {
    const admin = await registerAdmin();
    const otherAdmin = await registerUser({ email: 'other-admin@reloop.test', displayName: 'Other Admin' });
    await repositories.users.update(otherAdmin.user.id, { role: 'admin' });

    const self = await call('post', `/api/admin/users/${admin.user.id}/suspend`, { user: admin });
    expect(self.status).toBe(409);
    expect(self.body.error.code).toBe('invalid_transition');

    const other = await call('post', `/api/admin/users/${otherAdmin.user.id}/suspend`, { user: admin });
    expect(other.status).toBe(409);
    expect(other.body.error.message).toBe('Admin accounts cannot be suspended from the console.');

    const missing = await call('post', '/api/admin/users/missing-id/suspend', { user: admin });
    expect(missing.status).toBe(404);
  });
});

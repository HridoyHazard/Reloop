import { beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { seedParts } from './parts.js';
import { TradeInError, createTradeInService, toPublicTradeIn } from './tradeins.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();
const PART_SLUG = 'iphone-13-oled-display'; // seeded at 12900 pence
const STUDENT = { _id: 'user-1', role: 'student', displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk' };
const OTHER_STUDENT = { _id: 'user-2', role: 'student', displayName: 'Grace Hopper', email: 'grace@ucl.ac.uk' };
const ADMIN = { _id: 'admin-1', role: 'admin' };

let repositories;
let service;

const validInput = (overrides = {}) => ({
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
  imageIds: ['img-1'],
  contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '+44 7700 900123' },
  fulfilment: 'collection',
  addressLine: '',
  postcode: '',
  ...overrides,
});

async function createRequest(overrides = {}) {
  return service.createRequest({ userId: STUDENT._id, input: validInput(overrides) });
}

async function createOpened(overrides = {}) {
  const created = await createRequest(overrides);
  await service.openForAdmin({ id: created.id, actor: ADMIN });
  return created;
}

beforeEach(async () => {
  repositories = createRepositories(createMemoryDatabase());
  await seedParts({ repositories, now: () => NOW });
  await repositories.images.insert({
    _id: 'img-1',
    ownerId: STUDENT._id,
    purpose: 'tradein',
    visibility: 'private',
    filename: 'ab/img-1.png',
    mime: 'image/png',
    bytes: 100,
    sha256: 'hash',
    width: 10,
    height: 10,
    createdAt: NOW_ISO,
  });
  service = createTradeInService({ repositories, now: () => NOW });
});

describe('createRequest', () => {
  it('creates a pending request with a server-computed estimate, pricing snapshot and history', async () => {
    const request = await createRequest();

    expect(request.id).toEqual(expect.any(String));
    expect(request.reference).toMatch(/^EX-[0-9A-F]{8}$/);
    expect(request).toMatchObject({
      userId: STUDENT._id,
      partSlug: PART_SLUG,
      fulfilment: 'collection',
      address: null,
      status: 'pending',
      valuation: null,
      estimatePence: 4100,
      imageIds: ['img-1'],
    });
    expect(request.partId).toEqual(expect.any(String));
    expect(request.oldPart).toMatchObject({ brand: 'Apple', model: 'iPhone 11', condition: 'good' });
    expect(request.pricing).toEqual({
      partPricePence: 12900,
      tradeInValuePence: 0,
      appliedCreditPence: 0,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 12900,
      currency: 'GBP',
    });
    expect(request.payment).toEqual({ status: 'unpaid', provider: null, sessionId: null, paidAt: null });
    expect(request.history).toEqual([
      { status: 'pending', at: NOW_ISO, by: STUDENT._id, note: 'Request submitted' },
    ]);
    expect(request).not.toHaveProperty('_id');

    const stored = await repositories.tradeIns.findById(request.id);
    expect(stored.estimatePence).toBe(4100);

    const notifications = await repositories.notifications.findMany({ userId: STUDENT._id });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      type: 'tradein_submitted',
      title: 'Exchange request received',
      readAt: null,
      link: `/account/exchanges/${request.id}`,
    });
    expect(notifications[0].body).toContain(request.reference);
  });

  it('uses postage when fulfilment is postal and normalises the postcode', async () => {
    const request = await createRequest({
      fulfilment: 'postage',
      addressLine: '10 Downing Street',
      postcode: 'sw1a 2aa',
    });

    expect(request.address).toEqual({ addressLine: '10 Downing Street', postcode: 'SW1A 2AA' });
    expect(request.pricing).toMatchObject({ postagePence: 349, payablePence: 13249 });
  });

  it('ignores client-supplied totals, credit, valuation and status', async () => {
    const request = await createRequest({
      payablePence: 1,
      estimatePence: 999999,
      appliedCreditPence: 12900,
      status: 'approved',
      pricing: { payablePence: 1, appliedCreditPence: 12900 },
      payment: { status: 'paid' },
      valuation: { assessedValuePence: 12000 },
    });

    expect(request.status).toBe('pending');
    expect(request.estimatePence).toBe(4100);
    expect(request.valuation).toBeNull();
    expect(request.pricing.payablePence).toBe(12900);
    expect(request.pricing.appliedCreditPence).toBe(0);
    expect(request.payment.status).toBe('unpaid');
  });

  it('rejects a part slug that is not in the exchange stock', async () => {
    await expect(createRequest({ partSlug: 'does-not-exist' })).rejects.toMatchObject({
      status: 422,
      code: 'invalid_part',
    });
    expect(await repositories.tradeIns.count()).toBe(0);
  });

  it('rejects a part that has been deactivated', async () => {
    const part = await repositories.parts.findOne({ slug: PART_SLUG });
    await repositories.parts.update(part._id, { active: false });

    await expect(createRequest()).rejects.toMatchObject({ status: 422, code: 'invalid_part' });
  });

  it('rejects an exchange request when the replacement part is out of stock', async () => {
    const part = await repositories.parts.findOne({ slug: PART_SLUG });
    await repositories.parts.update(part._id, { stock: 0 });

    await expect(createRequest()).rejects.toMatchObject({ status: 422, code: 'invalid_part' });
    expect(await repositories.tradeIns.count()).toBe(0);
  });

  it('rejects photos that do not exist, belong to someone else, or are not private trade-in photos', async () => {
    await repositories.images.insert({
      _id: 'img-other',
      ownerId: OTHER_STUDENT._id,
      purpose: 'tradein',
      visibility: 'private',
      filename: 'cd/img-other.png',
      mime: 'image/png',
      bytes: 100,
      sha256: 'hash',
      width: 10,
      height: 10,
      createdAt: NOW_ISO,
    });
    await repositories.images.insert({
      _id: 'img-public',
      ownerId: STUDENT._id,
      purpose: 'listing',
      visibility: 'public',
      filename: 'ef/img-public.png',
      mime: 'image/png',
      bytes: 100,
      sha256: 'hash',
      width: 10,
      height: 10,
      createdAt: NOW_ISO,
    });

    for (const imageIds of [['missing'], ['img-other'], ['img-public'], ['img-1', 'missing']]) {
      await expect(createRequest({ imageIds })).rejects.toMatchObject({
        status: 422,
        code: 'invalid_images',
      });
    }
    expect(await repositories.tradeIns.count()).toBe(0);
  });
});

describe('state machine', () => {
  it('moves pending → under_review when an admin opens it, appending history and a notification', async () => {
    const created = await createRequest();

    const opened = await service.openForAdmin({ id: created.id, actor: ADMIN });

    expect(opened.status).toBe('under_review');
    expect(opened.history.map((entry) => entry.status)).toEqual(['pending', 'under_review']);
    expect(opened.history[1]).toEqual({
      status: 'under_review',
      at: NOW_ISO,
      by: ADMIN._id,
      note: 'Review started',
    });
    const stored = await repositories.tradeIns.findById(created.id);
    expect(stored.status).toBe('under_review');
    const notifications = await repositories.notifications.findMany({ userId: STUDENT._id });
    expect(notifications.some((note) => note.type === 'tradein_under_review')).toBe(true);
    const audit = await repositories.auditLog.findMany({ targetId: created.id });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorId: ADMIN._id, action: 'tradein.open', targetType: 'tradeIn' });
  });

  it('leaves a request unchanged when an admin reopens one that is already under review or decided', async () => {
    const created = await createRequest();
    await service.openForAdmin({ id: created.id, actor: ADMIN });
    const historyAfterOpen = (await repositories.tradeIns.findById(created.id)).history.length;

    const reopened = await service.openForAdmin({ id: created.id, actor: ADMIN });

    expect(reopened.status).toBe('under_review');
    expect(reopened.history).toHaveLength(historyAfterOpen);
    expect(await repositories.notifications.count({ userId: STUDENT._id, type: 'tradein_under_review' })).toBe(1);
  });

  it('refuses admin actions from a non-admin actor', async () => {
    const created = await createRequest();

    await expect(service.openForAdmin({ id: created.id, actor: STUDENT })).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
    });
    await expect(
      service.approve({ id: created.id, actor: STUDENT, assessedValuePence: 5000 }),
    ).rejects.toMatchObject({ status: 403, code: 'forbidden' });
    await expect(
      service.reject({ id: created.id, actor: STUDENT, reason: 'Not suitable for resale' }),
    ).rejects.toMatchObject({ status: 403, code: 'forbidden' });
    await expect(service.complete({ id: created.id, actor: STUDENT })).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
    });
  });

  it('refuses illegal jumps out of pending', async () => {
    const created = await createRequest();

    await expect(
      service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 5000 }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    await expect(
      service.reject({ id: created.id, actor: ADMIN, reason: 'Not suitable for resale' }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    await expect(service.complete({ id: created.id, actor: ADMIN })).rejects.toMatchObject({
      status: 409,
      code: 'invalid_transition',
    });
    expect((await repositories.tradeIns.findById(created.id)).status).toBe('pending');
  });

  it('refuses completion before approval and approval straight from under review without payment state', async () => {
    const created = await createOpened();

    await expect(service.complete({ id: created.id, actor: ADMIN })).rejects.toMatchObject({
      status: 409,
      code: 'invalid_transition',
    });
    expect((await repositories.tradeIns.findById(created.id)).status).toBe('under_review');
  });

  it('rejects from under review with a reason, notifies the student and freezes the record', async () => {
    const created = await createOpened();

    const rejected = await service.reject({
      id: created.id,
      actor: ADMIN,
      reason: 'The display is cracked and the board is water damaged.',
    });

    expect(rejected.status).toBe('rejected');
    expect(rejected.valuation).toEqual({
      assessedValuePence: null,
      assessedBy: ADMIN._id,
      assessedAt: NOW_ISO,
      notes: '',
      rejectionReason: 'The display is cracked and the board is water damaged.',
    });
    expect(rejected.pricing.appliedCreditPence).toBe(0);
    expect(rejected.history.map((entry) => entry.status)).toEqual(['pending', 'under_review', 'rejected']);
    expect(rejected.history[2]).toMatchObject({ status: 'rejected', by: ADMIN._id });

    const notifications = await repositories.notifications.findMany({ userId: STUDENT._id });
    const decision = notifications.find((note) => note.type === 'tradein_rejected');
    expect(decision.body).toContain('cracked');

    await expect(
      service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 5000 }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    await expect(
      service.reject({ id: created.id, actor: ADMIN, reason: 'Second rejection attempt' }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    await expect(service.complete({ id: created.id, actor: ADMIN })).rejects.toMatchObject({
      status: 409,
      code: 'invalid_transition',
    });
    expect((await repositories.tradeIns.findById(created.id)).status).toBe('rejected');
    expect((await repositories.tradeIns.findById(created.id)).history).toHaveLength(3);
  });

  it('refuses a rejection without a usable reason and keeps the request under review', async () => {
    const created = await createOpened();

    for (const reason of [undefined, '', 'no']) {
      await expect(
        service.reject({ id: created.id, actor: ADMIN, reason }),
      ).rejects.toMatchObject({ status: 422, code: 'invalid_rejection_reason' });
    }
    const stored = await repositories.tradeIns.findById(created.id);
    expect(stored.status).toBe('under_review');
  });

  it('completes an approved, paid request and then refuses every further transition', async () => {
    const created = await createOpened();
    await service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 5000 });
    await service.markPaid({ id: created.id, provider: 'recorded', sessionId: 'sess-1', actorId: 'admin-1' });

    const completed = await service.complete({ id: created.id, actor: ADMIN });

    expect(completed.status).toBe('completed');
    expect(completed.history.map((entry) => entry.status)).toEqual([
      'pending',
      'under_review',
      'approved',
      'completed',
    ]);
    expect(completed.history[3]).toMatchObject({ status: 'completed', by: ADMIN._id });
    const notifications = await repositories.notifications.findMany({ userId: STUDENT._id });
    expect(notifications.some((note) => note.type === 'tradein_completed')).toBe(true);

    await expect(service.complete({ id: created.id, actor: ADMIN })).rejects.toMatchObject({
      status: 409,
      code: 'invalid_transition',
    });
    await expect(
      service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 6000 }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    await expect(
      service.reject({ id: created.id, actor: ADMIN, reason: 'Too late to reject this now' }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    expect((await repositories.tradeIns.findById(created.id)).history).toHaveLength(4);
  });

  it('treats an unknown request id as not found', async () => {
    await expect(service.openForAdmin({ id: 'missing', actor: ADMIN })).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
    await expect(
      service.approve({ id: 'missing', actor: ADMIN, assessedValuePence: 5000 }),
    ).rejects.toMatchObject({ status: 404, code: 'not_found' });
    await expect(service.complete({ id: 'missing', actor: ADMIN })).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
  });
});

describe('assessment and approval', () => {
  it('refuses approval without a valid assessed value and leaves the request under review', async () => {
    const created = await createOpened();

    for (const assessedValuePence of [undefined, null, '5000', -1, 50.5, Number.NaN]) {
      await expect(
        service.approve({ id: created.id, actor: ADMIN, assessedValuePence }),
      ).rejects.toMatchObject({ status: 422, code: 'invalid_assessment_value' });
    }
    const stored = await repositories.tradeIns.findById(created.id);
    expect(stored.status).toBe('under_review');
    expect(stored.valuation).toBeNull();
  });

  it('approves and recomputes the pricing snapshot from the stored part price', async () => {
    const created = await createOpened({
      fulfilment: 'postage',
      addressLine: '10 Downing Street',
      postcode: 'SW1A 2AA',
    });
    const part = await repositories.parts.findOne({ slug: PART_SLUG });
    await repositories.parts.update(part._id, { pricePence: 15000 });

    const approved = await service.approve({
      id: created.id,
      actor: ADMIN,
      assessedValuePence: 5000,
      notes: 'Battery health verified at 86%.',
    });

    expect(approved.status).toBe('approved');
    expect(approved.valuation).toEqual({
      assessedValuePence: 5000,
      assessedBy: ADMIN._id,
      assessedAt: NOW_ISO,
      notes: 'Battery health verified at 86%.',
      rejectionReason: null,
    });
    expect(approved.pricing).toEqual({
      partPricePence: 15000,
      tradeInValuePence: 5000,
      appliedCreditPence: 5000,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 349,
      payablePence: 10349,
      currency: 'GBP',
    });
    expect(approved.payment).toEqual({ status: 'unpaid', provider: null, sessionId: null, paidAt: null });
    expect(approved.estimatePence).toBe(4100);
    expect(approved.history.map((entry) => entry.status)).toEqual(['pending', 'under_review', 'approved']);

    const notifications = await repositories.notifications.findMany({ userId: STUDENT._id });
    const decision = notifications.find((note) => note.type === 'tradein_approved');
    expect(decision.body).toContain('£50');
    expect(decision.body).toContain('£103.49');
    expect(decision.link).toBe(`/account/exchanges/${created.id}`);

    const audit = await repositories.auditLog.findMany({ targetId: created.id, action: 'tradein.assess' });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorId: ADMIN._id, targetType: 'tradeIn', targetId: created.id });
  });

  it('refuses a second approval or a rejection after approval', async () => {
    const created = await createOpened();
    await service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 5000 });

    await expect(
      service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 9000 }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });
    await expect(
      service.reject({ id: created.id, actor: ADMIN, reason: 'Changed our mind about this one' }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });

    const stored = await repositories.tradeIns.findById(created.id);
    expect(stored.valuation.assessedValuePence).toBe(5000);
    expect(stored.status).toBe('approved');
    expect(await repositories.auditLog.count({ targetId: created.id, action: 'tradein.assess' })).toBe(1);
  });

  it('reserves the last unit atomically so two approvals cannot oversell it', async () => {
    const first = await createOpened();
    const second = await createOpened();
    const part = await repositories.parts.findOne({ slug: PART_SLUG });
    await repositories.parts.update(part._id, { stock: 1 });

    const outcomes = await Promise.allSettled([
      service.approve({ id: first.id, actor: ADMIN, assessedValuePence: 5000 }),
      service.approve({ id: second.id, actor: ADMIN, assessedValuePence: 5000 }),
    ]);

    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    const rejected = outcomes.find((outcome) => outcome.status === 'rejected');
    expect(rejected?.status).toBe('rejected');
    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toMatchObject({ status: 409, code: 'part_unavailable' });
    }
    expect((await repositories.parts.findById(part._id)).stock).toBe(0);
  });

  it('accepts a zero valuation and charges the full part price plus postage', async () => {
    const created = await createOpened({ fulfilment: 'postage', addressLine: '10 Downing Street', postcode: 'SW1A 2AA' });

    const approved = await service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 0 });

    expect(approved.valuation.assessedValuePence).toBe(0);
    expect(approved.pricing).toMatchObject({
      appliedCreditPence: 0,
      payablePence: 13249,
    });
    expect(approved.payment.status).toBe('unpaid');
  });

  it('caps credit at the part price, reports unused credit and marks a zero balance as settled', async () => {
    const created = await createOpened();

    const approved = await service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 15000 });

    expect(approved.pricing).toEqual({
      partPricePence: 12900,
      tradeInValuePence: 15000,
      appliedCreditPence: 12900,
      unusedCreditPence: 2100,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 0,
      currency: 'GBP',
    });
    expect(approved.payment).toEqual({
      status: 'paid',
      provider: 'none',
      sessionId: null,
      paidAt: NOW_ISO,
    });

    const completed = await service.complete({ id: created.id, actor: ADMIN });
    expect(completed.status).toBe('completed');
  });
});

describe('payment and completion', () => {
  it('refuses handover while a balance is unpaid', async () => {
    const created = await createOpened({ fulfilment: 'postage', addressLine: '10 Downing Street', postcode: 'SW1A 2AA' });
    await service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 5000 });

    await expect(service.complete({ id: created.id, actor: ADMIN })).rejects.toMatchObject({
      status: 409,
      code: 'payment_required',
    });
    expect((await repositories.tradeIns.findById(created.id)).status).toBe('approved');
  });

  it('records payment only for approved requests, once, and notifies the student', async () => {
    const created = await createOpened();

    await expect(
      service.markPaid({ id: created.id, provider: 'recorded', sessionId: 'sess-1', actorId: 'admin-1' }),
    ).rejects.toMatchObject({ status: 409, code: 'invalid_transition' });

    await service.approve({ id: created.id, actor: ADMIN, assessedValuePence: 5000 });
    const paid = await service.markPaid({
      id: created.id,
      provider: 'recorded',
      sessionId: 'sess-1',
      actorId: 'admin-1',
    });

    expect(paid.payment).toEqual({
      status: 'paid',
      provider: 'recorded',
      sessionId: 'sess-1',
      paidAt: NOW_ISO,
    });
    const notifications = await repositories.notifications.findMany({ userId: STUDENT._id });
    expect(notifications.filter((note) => note.type === 'tradein_paid')).toHaveLength(1);

    const ledger = await repositories.payments.findMany({
      subjectType: 'tradeIn',
      subjectId: created.id,
    });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      provider: 'recorded',
      sessionId: 'sess-1',
      amountPence: paid.pricing.payablePence,
      currency: 'GBP',
      status: 'paid',
      createdAt: NOW_ISO,
    });

    const replayed = await service.markPaid({
      id: created.id,
      provider: 'recorded',
      sessionId: 'sess-2',
      actorId: 'admin-1',
    });
    expect(replayed.payment).toEqual(paid.payment);
    const after = await repositories.notifications.findMany({ userId: STUDENT._id });
    expect(after.filter((note) => note.type === 'tradein_paid')).toHaveLength(1);
  });

  it('refuses markPaid for unknown requests', async () => {
    await expect(
      service.markPaid({ id: 'missing', provider: 'recorded', sessionId: null, actorId: 'admin-1' }),
    ).rejects.toMatchObject({ status: 404, code: 'not_found' });
  });
});

describe('cancellation and ownership', () => {
  it('lets the owner withdraw a pending request, removing it from the store', async () => {
    const created = await createRequest();

    const result = await service.cancel({ id: created.id, userId: STUDENT._id });

    expect(result).toEqual({ cancelled: true });
    expect(await repositories.tradeIns.findById(created.id)).toBeNull();
    expect(await service.listForUser(STUDENT._id)).toEqual([]);
  });

  it('refuses cancellation once review has started and by anyone but the owner', async () => {
    const pending = await createRequest();
    await expect(service.cancel({ id: pending.id, userId: OTHER_STUDENT._id })).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
    await expect(service.cancel({ id: 'missing', userId: STUDENT._id })).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });

    const opened = await createOpened();
    await expect(service.cancel({ id: opened.id, userId: STUDENT._id })).rejects.toMatchObject({
      status: 409,
      code: 'invalid_transition',
    });
    expect(await repositories.tradeIns.findById(opened.id)).not.toBeNull();
  });

  it('shows a request only to its owner or an admin, hiding everyone else behind 404', async () => {
    const created = await createRequest();

    expect((await service.getForUser({ id: created.id, user: STUDENT })).id).toBe(created.id);
    expect((await service.getForUser({ id: created.id, user: ADMIN })).id).toBe(created.id);
    await expect(
      service.getForUser({ id: created.id, user: OTHER_STUDENT }),
    ).rejects.toMatchObject({ status: 404, code: 'not_found' });
    await expect(service.getForUser({ id: 'missing', user: STUDENT })).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
  });

  it('lists only the signed-in student’s requests, newest first', async () => {
    let clock = new Date('2026-12-20T10:00:00.000Z');
    service = createTradeInService({ repositories, now: () => clock });
    await repositories.images.insert({
      _id: 'img-other',
      ownerId: OTHER_STUDENT._id,
      purpose: 'tradein',
      visibility: 'private',
      filename: 'cd/img-other.png',
      mime: 'image/png',
      bytes: 100,
      sha256: 'hash',
      width: 10,
      height: 10,
      createdAt: NOW_ISO,
    });
    const first = await service.createRequest({ userId: STUDENT._id, input: validInput() });
    clock = new Date('2026-12-20T11:00:00.000Z');
    const second = await service.createRequest({ userId: STUDENT._id, input: validInput() });
    clock = new Date('2026-12-20T12:00:00.000Z');
    await service.createRequest({ userId: OTHER_STUDENT._id, input: validInput({ imageIds: ['img-other'] }) });

    const own = await service.listForUser(STUDENT._id);

    expect(own.map((request) => request.id)).toEqual([second.id, first.id]);
    expect(own.every((request) => request.userId === STUDENT._id)).toBe(true);
  });

  it('lists the admin queue with student details and supports a status filter', async () => {
    await repositories.users.insert({
      _id: STUDENT._id,
      email: STUDENT.email,
      displayName: STUDENT.displayName,
      role: 'student',
      status: 'active',
      studentStatus: 'verified',
      passwordHash: 'x',
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    let clock = new Date('2026-12-20T09:00:00.000Z');
    service = createTradeInService({ repositories, now: () => clock });
    const pending = await createRequest();
    clock = new Date('2026-12-20T10:00:00.000Z');
    const opened = await createOpened();
    await service.reject({ id: opened.id, actor: ADMIN, reason: 'Water damage is too extensive' });

    const all = await service.listAdmin();
    expect(all.map((request) => request.id)).toEqual([opened.id, pending.id]);
    expect(all[0].student).toMatchObject({
      id: STUDENT._id,
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      studentStatus: 'verified',
    });

    const rejectedOnly = await service.listAdmin({ status: 'rejected' });
    expect(rejectedOnly.map((request) => request.id)).toEqual([opened.id]);
    expect(await service.listAdmin({ status: 'unknown' })).toEqual([]);
  });
});

describe('toPublicTradeIn', () => {
  it('drops storage-only fields and keeps the contract shape', async () => {
    const created = await createRequest();
    const stored = await repositories.tradeIns.findById(created.id);

    const publicView = toPublicTradeIn(stored);

    expect(publicView).toEqual(created);
    expect(publicView).not.toHaveProperty('_id');
  });

  it('exposes TradeInError metadata', () => {
    const error = new TradeInError(409, 'invalid_transition', 'Nope');
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ status: 409, code: 'invalid_transition', message: 'Nope' });
  });
});

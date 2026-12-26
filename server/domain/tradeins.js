import crypto from 'node:crypto';
import { formatGBP } from '../../shared/pricing.js';
import { estimateTradeInValue } from '../../shared/valuation.js';
import {
  EXCHANGE_POSTAGE_PENCE,
  EXCHANGE_SERVICE_FEE_PENCE,
  calculateExchange,
} from '../../shared/parts-pricing.js';
import { tradeInSchema } from '../../shared/parts-validation.js';

export class TradeInError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {Array<{ field: string, message: string }>} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'TradeInError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

const NOT_FOUND_MESSAGE = "We couldn't find that exchange request.";
const FORBIDDEN_MESSAGE = 'You do not have access to this area.';
const MAX_ASSESSED_VALUE_PENCE = 200000;

/**
 * Drops the storage `_id` and exposes it as `id` without mutating the record.
 *
 * @param {object | null | undefined} record
 */
export function toPublicTradeIn(record) {
  if (!record) return null;
  const { _id, ...rest } = record;
  return { id: _id, ...rest };
}

function assertAdmin(actor) {
  if (!actor || actor.role !== 'admin') {
    throw new TradeInError(403, 'forbidden', FORBIDDEN_MESSAGE);
  }
}

function notFound() {
  return new TradeInError(404, 'not_found', NOT_FOUND_MESSAGE);
}

function notesText(value) {
  return typeof value === 'string' ? value.trim().slice(0, 1000) : '';
}

function isValidAssessedValue(value) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_ASSESSED_VALUE_PENCE;
}

function studentSummary(user) {
  if (!user) return null;
  return {
    id: user._id,
    displayName: user.displayName,
    email: user.email,
    studentStatus: user.studentStatus ?? null,
  };
}

/**
 * Exchange request domain service: creation, ownership, the admin assessment
 * state machine, server-side pricing and transition notifications.
 *
 * Status flow: pending → under_review → approved → completed, or
 * under_review → rejected. `rejected` and `completed` are terminal.
 *
 * @param {{
 *   repositories: { tradeIns: object, parts: object, images: object, notifications: object, auditLog: object, users?: object },
 *   now?: () => Date,
 * }} deps
 */
export function createTradeInService({ repositories, now = () => new Date() }) {
  const { tradeIns, parts, images, notifications, auditLog, users, payments } = repositories;

  async function notify({ userId, type, title, body, link, at }) {
    await notifications.insert({
      userId,
      type,
      title,
      body,
      link,
      readAt: null,
      createdAt: at,
    });
  }

  async function audit({ actorId, action, targetId, summary, at }) {
    await auditLog.insert({
      actorId,
      action,
      targetType: 'tradeIn',
      targetId,
      summary,
      at,
    });
  }

  async function allocateReference() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const reference = `EX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const clash = await tradeIns.findOne({ reference });
      if (!clash) return reference;
    }
    throw new Error('Unable to allocate a unique exchange reference');
  }

  async function loadRequest(id) {
    const record = await tradeIns.findById(id);
    if (!record) throw notFound();
    return record;
  }

  async function assertImagesOwned(userId, imageIds) {
    for (const imageId of imageIds) {
      const image = await images.findById(imageId);
      const owned =
        image &&
        image.ownerId === userId &&
        image.purpose === 'tradein' &&
        image.visibility === 'private';
      if (!owned) {
        throw new TradeInError(
          422,
          'invalid_images',
          'Some of those photos are missing or not yours. Upload your old-part photos again.',
        );
      }
    }
  }

  /**
   * Atomically reserves one unit of exchange stock using a compare-and-set
   * update, so two assessors cannot approve the last unit at the same time.
   */
  async function reserveStock(partId) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const part = await parts.findById(partId);
      if (!part || part.active === false || !Number.isInteger(part.stock) || part.stock <= 0) {
        return null;
      }

      const reserved = await parts.updateWhere(
        { _id: part._id, active: true, stock: part.stock },
        { stock: part.stock - 1, updatedAt: now().toISOString() },
      );
      if (reserved) return reserved;
    }
    return null;
  }

  async function releaseStock(partId) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const part = await parts.findById(partId);
      if (!part || !Number.isInteger(part.stock)) return;
      const released = await parts.updateWhere(
        { _id: part._id, stock: part.stock },
        { stock: part.stock + 1, updatedAt: now().toISOString() },
      );
      if (released) return;
    }
  }

  async function withStudent(record) {
    let student = null;
    if (users) {
      const user = await users.findById(record.userId);
      student = studentSummary(user);
    }
    return { ...toPublicTradeIn(record), student };
  }

  async function transitionOpen(record, actor) {
    const at = now().toISOString();
    const history = [
      ...(record.history ?? []),
      { status: 'under_review', at, by: actor._id, note: 'Review started' },
    ];
    const updated = await tradeIns.updateWhere(
      { _id: record._id, status: 'pending' },
      { status: 'under_review', history, updatedAt: at },
    );
    if (!updated) return loadRequest(record._id);

    await notify({
      userId: record.userId,
      type: 'tradein_under_review',
      title: 'Your exchange is being reviewed',
      body: `An assessor is checking the photos for exchange request ${record.reference}.`,
      link: `/account/exchanges/${record._id}`,
      at,
    });
    await audit({
      actorId: actor._id,
      action: 'tradein.open',
      targetId: record._id,
      summary: `Started review of ${record.reference}`,
      at,
    });

    return updated;
  }

  async function createRequest({ userId, input }) {
    const parsed = tradeInSchema.safeParse(input ?? {});
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'form',
        message: issue.message,
      }));
      throw new TradeInError(
        422,
        'validation_error',
        'Please check the highlighted details and try again.',
        details,
      );
    }

    const data = parsed.data;
    const part = await parts.findOne({ slug: data.partSlug, active: true });
    if (!part || !Number.isInteger(part.stock) || part.stock <= 0) {
      throw new TradeInError(
        422,
        'invalid_part',
        "That ReLoop part isn't available for exchange right now.",
      );
    }

    await assertImagesOwned(userId, data.imageIds);

    const estimate = estimateTradeInValue({
      category: data.oldPart.category,
      condition: data.oldPart.condition,
      ageMonths: data.oldPart.ageMonths,
      brand: data.oldPart.brand,
      partPricePence: part.pricePence,
    });
    if (!estimate) {
      throw new TradeInError(
        422,
        'invalid_valuation',
        "We couldn't estimate that part. Check the details and try again.",
      );
    }

    const postagePence = data.fulfilment === 'postage' ? EXCHANGE_POSTAGE_PENCE : 0;
    const pricing = calculateExchange({
      partPricePence: part.pricePence,
      tradeInValuePence: 0,
      serviceFeePence: EXCHANGE_SERVICE_FEE_PENCE,
      postagePence,
    });
    if (!pricing) throw new Error('Unable to calculate exchange pricing');

    const at = now().toISOString();
    const reference = await allocateReference();
    const record = await tradeIns.insert({
      reference,
      userId,
      partId: part._id,
      partSlug: part.slug,
      oldPart: data.oldPart,
      imageIds: data.imageIds,
      contact: data.contact,
      fulfilment: data.fulfilment,
      address:
        data.fulfilment === 'postage'
          ? {
              addressLine: data.addressLine.trim(),
              postcode: data.postcode.trim().toUpperCase(),
            }
          : null,
      estimatePence: estimate.estimatePence,
      valuation: null,
      pricing,
      status: 'pending',
      payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
      history: [{ status: 'pending', at, by: userId, note: 'Request submitted' }],
      createdAt: at,
      updatedAt: at,
    });

    await notify({
      userId,
      type: 'tradein_submitted',
      title: 'Exchange request received',
      body: `We've received exchange request ${reference}. We'll review your photos and confirm your trade-in value.`,
      link: `/account/exchanges/${record._id}`,
      at,
    });

    return toPublicTradeIn(record);
  }

  async function getForUser({ id, user }) {
    if (!user) throw new TradeInError(401, 'unauthenticated', 'Sign in to continue.');
    const record = await loadRequest(id);
    const allowed = record.userId === user._id || user.role === 'admin';
    if (!allowed) throw notFound();
    return toPublicTradeIn(record);
  }

  async function listForUser(userId) {
    const rows = await tradeIns.findMany({ userId }, { sort: { createdAt: -1 } });
    return rows.map(toPublicTradeIn);
  }

  async function getForAdmin({ id, actor }) {
    assertAdmin(actor);
    const record = await loadRequest(id);
    return withStudent(record);
  }

  async function openForAdmin({ id, actor }) {
    assertAdmin(actor);
    const record = await loadRequest(id);
    if (record.status !== 'pending') return withStudent(record);
    const updated = await transitionOpen(record, actor);
    return withStudent(updated);
  }

  async function listAdmin({ status } = {}) {
    const filter = status ? { status } : {};
    const rows = await tradeIns.findMany(filter, { sort: { createdAt: -1 } });
    if (!users) return rows.map(toPublicTradeIn);

    const userIds = [...new Set(rows.map((row) => row.userId).filter(Boolean))];
    const studentRows =
      userIds.length > 0 ? await users.findMany({ _id: { $in: userIds } }) : [];
    const students = new Map(studentRows.map((user) => [user._id, studentSummary(user)]));
    return rows.map((row) => ({
      ...toPublicTradeIn(row),
      student: students.get(row.userId) ?? null,
    }));
  }

  async function approve({ id, actor, assessedValuePence, notes }) {
    assertAdmin(actor);
    const record = await loadRequest(id);
    if (record.status !== 'under_review') {
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an exchange request under review can be approved.',
      );
    }
    if (!isValidAssessedValue(assessedValuePence)) {
      throw new TradeInError(
        422,
        'invalid_assessment_value',
        'Enter a trade-in value between £0 and £2,000 in whole pence.',
      );
    }

    const part = await reserveStock(record.partId);
    if (!part) {
      throw new TradeInError(409, 'part_unavailable', 'The target part is no longer available.');
    }

    const pricing = calculateExchange({
      partPricePence: part.pricePence,
      tradeInValuePence: assessedValuePence,
      serviceFeePence: EXCHANGE_SERVICE_FEE_PENCE,
      postagePence: record.fulfilment === 'postage' ? EXCHANGE_POSTAGE_PENCE : 0,
    });
    if (!pricing) {
      await releaseStock(record.partId);
      throw new Error('Unable to calculate exchange pricing');
    }

    const at = now().toISOString();
    const settled = pricing.payablePence === 0;
    const payment = settled
      ? { status: 'paid', provider: 'none', sessionId: null, paidAt: at }
      : { status: 'unpaid', provider: null, sessionId: null, paidAt: null };
    const valuation = {
      assessedValuePence,
      assessedBy: actor._id,
      assessedAt: at,
      notes: notesText(notes),
      rejectionReason: null,
    };
    const history = [
      ...(record.history ?? []),
      { status: 'approved', at, by: actor._id, note: 'Trade-in value approved' },
    ];

    const updated = await tradeIns.updateWhere(
      { _id: record._id, status: 'under_review' },
      {
        status: 'approved',
        valuation,
        pricing,
        payment,
        history,
        updatedAt: at,
      },
    );
    if (!updated) {
      await releaseStock(record.partId);
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an exchange request under review can be approved.',
      );
    }

    await notify({
      userId: record.userId,
      type: 'tradein_approved',
      title: 'Your trade-in value is approved',
      body: `We've approved ${formatGBP(assessedValuePence)} credit for ${record.reference}. Your balance to pay is ${formatGBP(pricing.payablePence)}.`,
      link: `/account/exchanges/${record._id}`,
      at,
    });
    await audit({
      actorId: actor._id,
      action: 'tradein.assess',
      targetId: record._id,
      summary: `Approved ${record.reference} at ${formatGBP(assessedValuePence)}`,
      at,
    });

    return toPublicTradeIn(updated);
  }

  async function reject({ id, actor, reason }) {
    assertAdmin(actor);
    const record = await loadRequest(id);
    if (record.status !== 'under_review') {
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an exchange request under review can be rejected.',
      );
    }
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (cleanReason.length < 5 || cleanReason.length > 500) {
      throw new TradeInError(
        422,
        'invalid_rejection_reason',
        'Give a short reason the student can act on.',
      );
    }

    const at = now().toISOString();
    const valuation = {
      assessedValuePence: null,
      assessedBy: actor._id,
      assessedAt: at,
      notes: '',
      rejectionReason: cleanReason,
    };
    const history = [
      ...(record.history ?? []),
      { status: 'rejected', at, by: actor._id, note: cleanReason },
    ];

    const updated = await tradeIns.updateWhere(
      { _id: record._id, status: 'under_review' },
      { status: 'rejected', valuation, history, updatedAt: at },
    );
    if (!updated) {
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an exchange request under review can be rejected.',
      );
    }

    await notify({
      userId: record.userId,
      type: 'tradein_rejected',
      title: 'Your exchange request was not approved',
      body: `We couldn't accept exchange request ${record.reference}: ${cleanReason}`,
      link: `/account/exchanges/${record._id}`,
      at,
    });
    await audit({
      actorId: actor._id,
      action: 'tradein.reject',
      targetId: record._id,
      summary: `Rejected ${record.reference}: ${cleanReason}`,
      at,
    });

    return toPublicTradeIn(updated);
  }

  async function complete({ id, actor }) {
    assertAdmin(actor);
    const record = await loadRequest(id);
    if (record.status !== 'approved') {
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an approved exchange request can be completed.',
      );
    }
    if (record.payment?.status !== 'paid') {
      throw new TradeInError(
        409,
        'payment_required',
        'The outstanding balance must be paid before the exchange can be completed.',
      );
    }

    const at = now().toISOString();
    const history = [
      ...(record.history ?? []),
      { status: 'completed', at, by: actor._id, note: 'Handover completed' },
    ];
    const updated = await tradeIns.updateWhere(
      { _id: record._id, status: 'approved', 'payment.status': 'paid' },
      { status: 'completed', history, updatedAt: at },
    );
    if (!updated) {
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an approved, paid exchange request can be completed.',
      );
    }

    await notify({
      userId: record.userId,
      type: 'tradein_completed',
      title: 'Your exchange is complete',
      body: `Exchange request ${record.reference} is complete. Thanks for keeping parts in circulation.`,
      link: `/account/exchanges/${record._id}`,
      at,
    });
    await audit({
      actorId: actor._id,
      action: 'tradein.complete',
      targetId: record._id,
      summary: `Completed ${record.reference}`,
      at,
    });

    return toPublicTradeIn(updated);
  }

  async function markPaid({ id, provider, sessionId, actorId, eventId = null }) {
    const record = await loadRequest(id);
    if (record.payment?.status === 'paid') {
      return toPublicTradeIn(record);
    }
    if (record.status !== 'approved') {
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an approved exchange request can take a payment.',
      );
    }

    const at = now().toISOString();
    const payment = {
      status: 'paid',
      provider: provider ?? 'recorded',
      sessionId: sessionId ?? null,
      paidAt: at,
    };
    const updated = await tradeIns.updateWhere(
      { _id: record._id, status: 'approved', 'payment.status': { $ne: 'paid' } },
      { payment, updatedAt: at },
    );
    if (!updated) {
      const latest = await loadRequest(record._id);
      if (latest.payment?.status === 'paid') return toPublicTradeIn(latest);
      throw new TradeInError(
        409,
        'invalid_transition',
        'Only an approved exchange request can take a payment.',
      );
    }

    if (payments) {
      await payments.insert({
        subjectType: 'tradeIn',
        subjectId: record._id,
        provider: payment.provider,
        sessionId: payment.sessionId,
        eventId,
        amountPence: record.pricing?.payablePence ?? 0,
        currency: record.pricing?.currency ?? 'GBP',
        status: 'paid',
        createdAt: at,
      });
    }

    await notify({
      userId: record.userId,
      type: 'tradein_paid',
      title: 'Payment received',
      body: `We've received your payment for exchange request ${record.reference}.`,
      link: `/account/exchanges/${record._id}`,
      at,
    });
    if (actorId) {
      await audit({
        actorId,
        action: 'tradein.paid',
        targetId: record._id,
        summary: `Recorded payment for ${record.reference}`,
        at,
      });
    }

    return toPublicTradeIn(updated);
  }

  /**
   * Clears a pending card session after Stripe expires it. The session id
   * check prevents an old expired event from clearing a newer retry session.
   */
  async function resetPendingPayment({ id, sessionId = null }) {
    const filter = {
      _id: id,
      status: 'approved',
      'payment.status': 'pending',
    };
    if (sessionId) filter['payment.sessionId'] = sessionId;

    const at = now().toISOString();
    const updated = await tradeIns.updateWhere(filter, {
      payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
      updatedAt: at,
    });
    return updated ? toPublicTradeIn(updated) : null;
  }

  async function cancel({ id, userId }) {
    const record = await loadRequest(id);
    if (record.userId !== userId) throw notFound();
    if (record.status !== 'pending') {
      throw new TradeInError(
        409,
        'invalid_transition',
        'This request is already being reviewed and cannot be withdrawn.',
      );
    }
    await tradeIns.delete(record._id);
    return { cancelled: true };
  }

  return {
    createRequest,
    getForUser,
    listForUser,
    getForAdmin,
    openForAdmin,
    listAdmin,
    approve,
    reject,
    complete,
    markPaid,
    resetPendingPayment,
    cancel,
  };
}

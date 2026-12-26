import crypto from 'node:crypto';
import { calculateOrderTotal } from '../../shared/marketplace-pricing.js';
import { orderCreateSchema } from '../../shared/parts-validation.js';

const NOT_FOUND_MESSAGE = "We couldn't find that order.";
const FORBIDDEN_MESSAGE = 'You do not have access to this area.';

/** Domain error carrying the HTTP status and stable API error code. */
export class OrderError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {Array<{ field: string, message: string }>} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'OrderError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

/**
 * Drops the storage `_id` and exposes it as `id` without mutating the record.
 *
 * @param {object | null | undefined} record
 */
export function toPublicOrder(record) {
  if (!record) return null;
  const { _id, ...rest } = record;
  return { id: _id, ...rest };
}

function validationError(error) {
  return new OrderError(
    422,
    'validation_error',
    'Please check the highlighted details and try again.',
    error.issues.map((issue) => ({
      field: issue.path.join('.') || 'form',
      message: issue.message,
    })),
  );
}

function notFound() {
  return new OrderError(404, 'not_found', NOT_FOUND_MESSAGE);
}

function forbidden() {
  return new OrderError(403, 'forbidden', FORBIDDEN_MESSAGE);
}

function invalidTransition(message) {
  return new OrderError(409, 'invalid_transition', message);
}

function assertAdmin(actor) {
  if (!actor || actor.role !== 'admin') throw forbidden();
}

function userSummary(user, fallbackId) {
  return {
    id: user?._id ?? fallbackId,
    displayName: user?.displayName ?? 'ReLoop user',
    email: user?.email ?? '',
  };
}

function cleanNote(value) {
  return typeof value === 'string' ? value.trim().slice(0, 500) : '';
}

/**
 * Peer-to-peer used-parts order domain service. Totals are recomputed from the
 * stored listing, reservations are atomic, and every payment/payout change is
 * written to the payment ledger before both sides are notified.
 *
 * Status flow: pending_payment → paid → completed, with pending_payment →
 * cancelled. `completed` and `cancelled` are terminal.
 *
 * @param {{
 *   repositories: {
 *     orders: object,
 *     listings: object,
 *     users: object,
 *     notifications: object,
 *     payments: object,
 *     auditLog: object,
 *   },
 *   now?: () => Date,
 * }} deps
 */
export function createOrderService({ repositories, now = () => new Date() }) {
  const { orders, listings, users, notifications, payments, auditLog } = repositories;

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
      targetType: 'order',
      targetId,
      summary,
      at,
    });
  }

  async function loadOrder(id) {
    const record = await orders.findById(id);
    if (!record) throw notFound();
    return record;
  }

  async function allocateReference() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const reference = `OR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const clash = await orders.findOne({ reference });
      if (!clash) return reference;
    }
    throw new Error('Unable to allocate a unique order reference');
  }

  async function createOrder({ buyerId, input }) {
    const parsed = orderCreateSchema.safeParse(input ?? {});
    if (!parsed.success) throw validationError(parsed.error);
    const data = parsed.data;

    const listing = await listings.findById(data.listingId);
    if (!listing) throw notFound();
    if (listing.sellerId === buyerId) {
      throw new OrderError(409, 'own_listing', "You can't buy your own listing.");
    }
    if (listing.status !== 'active') {
      throw invalidTransition('This listing is no longer available to buy.');
    }

    const amount = calculateOrderTotal({
      itemPence: listing.pricePence,
      fulfilment: data.fulfilment,
    });
    if (!amount) throw new Error('Unable to calculate order total');

    const at = now().toISOString();
    const reserved = await listings.updateWhere(
      { _id: listing._id, status: 'active' },
      { status: 'reserved', updatedAt: at },
    );
    if (!reserved) {
      throw invalidTransition('This listing is no longer available to buy.');
    }

    const address =
      data.fulfilment === 'postage'
        ? {
            addressLine: data.addressLine.trim(),
            postcode: data.postcode.trim().toUpperCase(),
          }
        : null;
    const reference = await allocateReference();
    const record = {
      reference,
      listingId: listing._id,
      buyerId,
      sellerId: listing.sellerId,
      item: {
        title: listing.title,
        pricePence: listing.pricePence,
        condition: listing.condition,
        imageId: listing.imageIds?.[0] ?? null,
      },
      amount,
      fulfilment: data.fulfilment,
      address,
      status: 'pending_payment',
      payment: {
        provider: null,
        sessionId: null,
        paymentIntentId: null,
        status: 'unpaid',
        paidAt: null,
      },
      payout: { status: 'held', amountPence: listing.pricePence, releasedAt: null },
      history: [{ status: 'pending_payment', at, by: buyerId, note: 'Order created' }],
      createdAt: at,
      updatedAt: at,
    };

    try {
      const inserted = await orders.insert(record);
      return toPublicOrder(inserted);
    } catch (error) {
      await listings
        .updateWhere({ _id: listing._id, status: 'reserved' }, { status: 'active', updatedAt: at })
        .catch(() => {});
      throw error;
    }
  }

  async function rollbackOrder({ id }) {
    const record = await orders.findById(id);
    if (!record) return null;

    if (record.status !== 'pending_payment' || record.payment?.status === 'paid') {
      throw invalidTransition('Only an unpaid pending order can be rolled back.');
    }

    const at = now().toISOString();
    await orders.delete(record._id);
    await listings.updateWhere(
      { _id: record.listingId, status: 'reserved' },
      { status: 'active', updatedAt: at },
    );
    return { rolledBack: true };
  }

  async function attachCheckoutSession({ id, provider, sessionId }) {
    const record = await loadOrder(id);
    const at = now().toISOString();
    const payment = {
      provider: provider ?? null,
      sessionId: sessionId ?? null,
      paymentIntentId: record.payment?.paymentIntentId ?? null,
      status: record.payment?.status ?? 'unpaid',
      paidAt: record.payment?.paidAt ?? null,
    };

    const updated = await orders.update(record._id, { payment, updatedAt: at });
    return toPublicOrder(updated);
  }

  async function markPaid({
    id,
    provider,
    sessionId = null,
    paymentIntentId = null,
    eventId = null,
    actorId = null,
    note,
  }) {
    const record = await loadOrder(id);
    if (record.payment?.status === 'paid') return toPublicOrder(record);
    if (record.status !== 'pending_payment') {
      throw invalidTransition('Only a pending unpaid order can take a payment.');
    }

    const at = now().toISOString();
    const clean = cleanNote(note);
    const payment = {
      provider: provider ?? 'recorded',
      sessionId: sessionId ?? record.payment?.sessionId ?? null,
      paymentIntentId: paymentIntentId ?? record.payment?.paymentIntentId ?? null,
      status: 'paid',
      paidAt: at,
    };
    const history = [
      ...(record.history ?? []),
      {
        status: 'paid',
        at,
        by: actorId ?? record.buyerId,
        note: clean || 'Payment received',
      },
    ];

    const updated = await orders.updateWhere(
      { _id: record._id, status: 'pending_payment' },
      { status: 'paid', payment, history, updatedAt: at },
    );
    if (!updated) {
      const latest = await orders.findById(record._id);
      if (latest?.payment?.status === 'paid') return toPublicOrder(latest);
      throw invalidTransition('Only a pending unpaid order can take a payment.');
    }

    await payments.insert({
      subjectType: 'order',
      subjectId: record._id,
      provider: payment.provider,
      sessionId: payment.sessionId,
      eventId: eventId ?? null,
      amountPence: record.amount.totalPence,
      currency: 'GBP',
      status: 'paid',
      createdAt: at,
    });

    await notify({
      userId: record.buyerId,
      type: 'order_paid',
      title: 'Payment received',
      body: `We've received your payment for order ${record.reference}.`,
      link: '/account/purchases',
      at,
    });
    await notify({
      userId: record.sellerId,
      type: 'order_sold',
      title: 'Your part has been paid for',
      body: `Order ${record.reference} has been paid. Confirm receipt with the buyer before payout.`,
      link: '/account/sales',
      at,
    });

    if (actorId) {
      await audit({
        actorId,
        action: 'order.paid',
        targetId: record._id,
        summary: clean
          ? `Recorded payment for ${record.reference}: ${clean}`
          : `Recorded payment for ${record.reference}`,
        at,
      });
    }

    return toPublicOrder(updated);
  }

  async function confirmReceipt({ id, actor }) {
    const record = await loadOrder(id);
    if (!actor || record.buyerId !== actor._id) {
      if (actor && record.sellerId === actor._id) throw forbidden();
      throw notFound();
    }
    if (record.status !== 'paid') {
      throw invalidTransition('Only a paid order can be marked as received.');
    }

    const at = now().toISOString();
    const history = [
      ...(record.history ?? []),
      { status: 'received', at, by: actor._id, note: 'Buyer confirmed receipt' },
      { status: 'completed', at, by: actor._id, note: 'Order completed' },
    ];
    const payout = {
      status: 'released',
      amountPence: record.item.pricePence,
      releasedAt: at,
    };

    const updated = await orders.updateWhere(
      { _id: record._id, status: 'paid' },
      { status: 'completed', payout, history, updatedAt: at },
    );
    if (!updated) {
      throw invalidTransition('Only a paid order can be marked as received.');
    }

    await payments.insert({
      subjectType: 'order',
      subjectId: record._id,
      provider: record.payment?.provider ?? 'recorded',
      sessionId: record.payment?.sessionId ?? null,
      eventId: null,
      amountPence: record.item.pricePence,
      currency: 'GBP',
      status: 'payout_released',
      createdAt: at,
    });

    await notify({
      userId: record.sellerId,
      type: 'payout_released',
      title: 'Payout released',
      body: `The buyer confirmed receipt for order ${record.reference}. Your payout has been released.`,
      link: '/account/sales',
      at,
    });
    await notify({
      userId: record.buyerId,
      type: 'order_completed',
      title: 'Order complete',
      body: `Thanks for confirming receipt of order ${record.reference}.`,
      link: '/account/purchases',
      at,
    });

    return toPublicOrder(updated);
  }

  async function cancel({ id, actor }) {
    const record = await loadOrder(id);
    if (!actor || record.buyerId !== actor._id) {
      if (actor && record.sellerId === actor._id) throw forbidden();
      throw notFound();
    }
    if (record.status !== 'pending_payment' || record.payment?.status === 'paid') {
      throw invalidTransition('This order can no longer be cancelled.');
    }

    const at = now().toISOString();
    const history = [
      ...(record.history ?? []),
      { status: 'cancelled', at, by: actor._id, note: 'Order cancelled' },
    ];
    const payout = {
      status: 'void',
      amountPence: record.item.pricePence,
      releasedAt: null,
    };

    const updated = await orders.updateWhere(
      { _id: record._id, status: 'pending_payment' },
      { status: 'cancelled', payout, history, updatedAt: at },
    );
    if (!updated) {
      throw invalidTransition('This order can no longer be cancelled.');
    }

    await listings.updateWhere(
      { _id: record.listingId, status: 'reserved' },
      { status: 'active', updatedAt: at },
    );

    return toPublicOrder(updated);
  }

  async function getForUser({ id, actor }) {
    const record = await loadOrder(id);
    if (!actor || (record.buyerId !== actor._id && record.sellerId !== actor._id)) {
      throw notFound();
    }
    return toPublicOrder(record);
  }

  async function listForUser({ actor, role = 'buyer' }) {
    const filter = role === 'seller' ? { sellerId: actor._id } : { buyerId: actor._id };
    const rows = await orders.findMany(filter, { sort: { createdAt: -1 } });
    return rows.map(toPublicOrder);
  }

  async function listAdmin({ actor, status } = {}) {
    assertAdmin(actor);
    const filter = {};
    if (typeof status === 'string' && status.trim()) filter.status = status.trim();
    const rows = await orders.findMany(filter, { sort: { createdAt: -1 } });
    const userIds = [
      ...new Set(rows.flatMap((row) => [row.buyerId, row.sellerId]).filter(Boolean)),
    ];
    const userRows =
      userIds.length > 0 ? await users.findMany({ _id: { $in: userIds } }) : [];
    const usersById = new Map(userRows.map((user) => [user._id, user]));

    return rows.map((row) => {
      const buyer = usersById.get(row.buyerId);
      const seller = usersById.get(row.sellerId);
      return {
        ...toPublicOrder(row),
        buyer: userSummary(buyer, row.buyerId),
        seller: userSummary(seller, row.sellerId),
      };
    });
  }

  return {
    createOrder,
    rollbackOrder,
    attachCheckoutSession,
    markPaid,
    confirmReceipt,
    cancel,
    getForUser,
    listForUser,
    listAdmin,
  };
}

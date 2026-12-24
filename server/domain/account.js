function toPublicPayment(record) {
  if (!record) return null;
  const { _id, ...rest } = record;
  return { id: _id, ...rest };
}

function sortNewestFirst(rows) {
  return [...rows].sort((left, right) => {
    const leftTime = Date.parse(left.createdAt ?? '') || 0;
    const rightTime = Date.parse(right.createdAt ?? '') || 0;
    if (rightTime !== leftTime) return rightTime - leftTime;
    return String(right._id ?? right.id ?? '').localeCompare(String(left._id ?? left.id ?? ''));
  });
}

/**
 * Account dashboard service: summary counts and a user-scoped payment ledger.
 * All queries are filtered by the authenticated user id; no other account's
 * records can be counted or listed.
 *
 * @param {{
 *   repositories: {
 *     tradeIns: object,
 *     listings: object,
 *     orders: object,
 *     notifications: object,
 *     payments: object,
 *   },
 * }} deps
 */
export function createAccountService({ repositories }) {
  const { tradeIns, listings, orders, notifications, payments } = repositories;

  async function collectLedgerEntries(userId) {
    const [buyerOrders, sellerOrders, userTradeIns] = await Promise.all([
      orders.findMany({ buyerId: userId }),
      orders.findMany({ sellerId: userId }),
      tradeIns.findMany({ userId }),
    ]);
    const orderIds = [
      ...new Set([...buyerOrders, ...sellerOrders].map((order) => order._id).filter(Boolean)),
    ];
    const tradeInIds = [...new Set(userTradeIns.map((request) => request._id).filter(Boolean))];

    const [orderEntries, tradeInEntries] = await Promise.all([
      orderIds.length > 0
        ? payments.findMany({ subjectType: 'order', subjectId: { $in: orderIds } })
        : Promise.resolve([]),
      tradeInIds.length > 0
        ? payments.findMany({ subjectType: 'tradeIn', subjectId: { $in: tradeInIds } })
        : Promise.resolve([]),
    ]);

    return sortNewestFirst([...orderEntries, ...tradeInEntries]);
  }

  async function listPayments({ userId }) {
    const entries = await collectLedgerEntries(userId);
    return entries.map(toPublicPayment);
  }

  async function getSummary({ userId }) {
    const [
      exchanges,
      history,
      activeListings,
      purchases,
      sales,
      unreadNotifications,
      ledgerEntries,
    ] = await Promise.all([
      tradeIns.count({ userId }),
      tradeIns.count({ userId, status: { $in: ['completed', 'rejected'] } }),
      listings.count({ sellerId: userId, status: 'active' }),
      orders.count({ buyerId: userId }),
      orders.count({ sellerId: userId }),
      notifications.count({ userId, readAt: null }),
      collectLedgerEntries(userId),
    ]);

    return {
      exchanges,
      activeListings,
      purchases,
      sales,
      unreadNotifications,
      history,
      payments: ledgerEntries.length,
    };
  }

  return { getSummary, listPayments };
}

/**
 * Index definitions for the `reloop` database. Applied idempotently at boot
 * and safe to re-run after a schema change.
 */

const SPECS = {
  users: [{ keys: { email: 1 }, options: { unique: true, name: 'users_email_unique' } }],
  sessions: [
    { keys: { tokenHash: 1 }, options: { unique: true, name: 'sessions_token_unique' } },
    { keys: { expireAt: 1 }, options: { expireAfterSeconds: 0, name: 'sessions_expire_at_ttl' } },
    { keys: { userId: 1 }, options: { name: 'sessions_user' } },
  ],
  parts: [
    { keys: { slug: 1 }, options: { unique: true, name: 'parts_slug_unique' } },
    { keys: { active: 1, featured: -1 }, options: { name: 'parts_active_featured' } },
  ],
  tradeIns: [
    { keys: { reference: 1 }, options: { unique: true, name: 'tradeins_reference_unique' } },
    { keys: { userId: 1, createdAt: -1 }, options: { name: 'tradeins_user_created' } },
    { keys: { status: 1, createdAt: 1 }, options: { name: 'tradeins_status_created' } },
  ],
  listings: [
    { keys: { status: 1, category: 1, pricePence: 1 }, options: { name: 'listings_browse' } },
    { keys: { sellerId: 1, createdAt: -1 }, options: { name: 'listings_seller_created' } },
    {
      keys: { title: 'text', description: 'text', brand: 'text', model: 'text' },
      options: { name: 'listings_text' },
    },
  ],
  orders: [
    { keys: { reference: 1 }, options: { unique: true, name: 'orders_reference_unique' } },
    { keys: { buyerId: 1, createdAt: -1 }, options: { name: 'orders_buyer_created' } },
    { keys: { sellerId: 1, createdAt: -1 }, options: { name: 'orders_seller_created' } },
  ],
  images: [
    { keys: { ownerId: 1 }, options: { name: 'images_owner' } },
    { keys: { sha256: 1 }, options: { name: 'images_sha256' } },
  ],
  reports: [
    { keys: { status: 1, createdAt: 1 }, options: { name: 'reports_status_created' } },
    { keys: { targetType: 1, targetId: 1 }, options: { name: 'reports_target' } },
  ],
  notifications: [
    { keys: { userId: 1, createdAt: -1 }, options: { name: 'notifications_user_created' } },
    { keys: { userId: 1, readAt: 1 }, options: { name: 'notifications_user_unread' } },
  ],
  savedSearches: [
    { keys: { userId: 1, createdAt: -1 }, options: { name: 'saved_searches_user_created' } },
  ],
  payments: [{ keys: { subjectId: 1 }, options: { name: 'payments_subject' } }],
  auditLog: [{ keys: { at: -1 }, options: { name: 'audit_at' } }],
  webhookEvents: [{ keys: { eventId: 1 }, options: { unique: true, name: 'webhook_events_unique' } }],
};

/**
 * @param {import('mongodb').Db} mongoDb raw MongoDB Db handle
 */
export async function ensureIndexes(mongoDb) {
  for (const [name, specs] of Object.entries(SPECS)) {
    const collection = mongoDb.collection(name);
    for (const spec of specs) {
      await collection.createIndex(spec.keys, spec.options);
    }
  }
}

export const INDEX_SPECS = SPECS;

const NOT_FOUND_NOTIFICATION = "We couldn't find that notification.";

export class NotificationError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'NotificationError';
    this.status = status;
    this.code = code;
  }
}

export function toPublicNotification(record) {
  if (!record) return null;
  const { _id, ...rest } = record;
  return { id: _id, ...rest };
}

/**
 * In-app notifications are always scoped to their owning user. Unknown and
 * another user's notification ids are indistinguishable (`404`).
 *
 * @param {{ repositories: { notifications: object }, now?: () => Date }} deps
 */
export function createNotificationService({ repositories, now = () => new Date() }) {
  const { notifications } = repositories;

  async function listForUser({ userId }) {
    const rows = await notifications.findMany(
      { userId },
      { sort: { createdAt: -1 }, limit: 100 },
    );
    return rows.map(toPublicNotification);
  }

  async function markRead({ id, userId }) {
    const record = await notifications.findById(id);
    if (!record || record.userId !== userId) {
      throw new NotificationError(404, 'not_found', NOT_FOUND_NOTIFICATION);
    }
    if (record.readAt) return toPublicNotification(record);

    const updated = await notifications.update(record._id, {
      readAt: now().toISOString(),
    });
    return toPublicNotification(updated);
  }

  async function markAllRead({ userId }) {
    const unread = await notifications.findMany({ userId, readAt: null });
    if (unread.length === 0) return 0;

    const at = now().toISOString();
    for (const record of unread) {
      await notifications.update(record._id, { readAt: at });
    }
    return unread.length;
  }

  return { listForUser, markRead, markAllRead };
}

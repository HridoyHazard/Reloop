import crypto from 'node:crypto';

export const SESSION_COOKIE = 'reloop_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_TOUCH_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Cookie name for the session, overridable with SESSION_COOKIE_NAME.
 * Resolved at request time so `.env` loaded at boot is respected.
 * @param {Record<string, string | undefined>} [env]
 */
export function sessionCookieName(env = process.env) {
  const configured = typeof env?.SESSION_COOKIE_NAME === 'string' ? env.SESSION_COOKIE_NAME.trim() : '';
  return configured || SESSION_COOKIE;
}

/**
 * @param {string} token
 * @returns {string} SHA-256 hex digest stored in place of the token
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Creates an opaque session token. Only its hash is stored.
 *
 * @param {{
 *   sessions: { insert: (doc: object) => Promise<object> },
 *   userId: string,
 *   now?: () => Date,
 * }} input
 * @returns {Promise<{ token: string, session: object }>}
 */
export async function createSession({ sessions, userId, now = () => new Date() }) {
  const token = crypto.randomBytes(32).toString('base64url');
  const at = now();
  const session = await sessions.insert({
    userId,
    tokenHash: hashToken(token),
    createdAt: at.toISOString(),
    expiresAt: new Date(at.getTime() + SESSION_TTL_MS).toISOString(),
    // Real Date for the MongoDB TTL index (TTL ignores ISO strings).
    expireAt: new Date(at.getTime() + SESSION_TTL_MS),
    lastSeenAt: at.toISOString(),
  });

  return { token, session };
}

/**
 * @param {{
 *   sessions: object,
 *   token: string | undefined,
 *   now?: () => Date,
 * }} input
 * @returns {Promise<object | null>}
 */
export async function findValidSession({ sessions, token, now = () => new Date() }) {
  if (typeof token !== 'string' || !token) return null;

  const session = await sessions.findOne({ tokenHash: hashToken(token) });
  if (!session) return null;

  const at = now();
  if (Date.parse(session.expiresAt) <= at.getTime()) {
    await sessions.delete(session._id);
    return null;
  }

  if (at.getTime() - Date.parse(session.lastSeenAt) >= SESSION_TOUCH_INTERVAL_MS) {
    const touched = await sessions.update(session._id, { lastSeenAt: at.toISOString() });
    return touched ?? session;
  }

  return session;
}

/**
 * @param {{ sessions: object, token: string | undefined }} input
 * @returns {Promise<boolean>}
 */
export async function revokeSession({ sessions, token }) {
  if (typeof token !== 'string' || !token) return false;
  const session = await sessions.findOne({ tokenHash: hashToken(token) });
  if (!session) return false;
  return sessions.delete(session._id);
}

/**
 * @param {{ sessions: object, userId: string }} input
 * @returns {Promise<number>} number of sessions removed
 */
export async function revokeUserSessions({ sessions, userId }) {
  const rows = await sessions.findMany({ userId });
  let removed = 0;
  for (const row of rows) {
    if (await sessions.delete(row._id)) removed += 1;
  }
  return removed;
}

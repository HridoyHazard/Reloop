const FORBIDDEN_MESSAGE = 'You do not have access to this area.';

/** Domain error carrying the HTTP status and stable API error code. */
export class AdminUserError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'AdminUserError';
    this.status = status;
    this.code = code;
  }
}

function assertAdmin(actor) {
  if (!actor || actor.role !== 'admin') {
    throw new AdminUserError(403, 'forbidden', FORBIDDEN_MESSAGE);
  }
}

function toPublicUser(record) {
  if (!record) return null;
  const { _id, passwordHash: _passwordHash, ...rest } = record;
  return { id: _id, ...rest };
}

/**
 * Minimal admin account management: list users and suspend/restore accounts.
 * Suspension blocks sign-in and invalidates existing sessions.
 *
 * @param {{
 *   repositories: { users: object, sessions: object, auditLog: object },
 *   now?: () => Date,
 * }} deps
 */
export function createAdminUserService({ repositories, now = () => new Date() }) {
  const { users, sessions, auditLog } = repositories;

  async function list({ actor, status, q } = {}) {
    assertAdmin(actor);
    const filter = {};
    if (status === 'active' || status === 'suspended') filter.status = status;
    const rows = await users.findMany(filter, { sort: { createdAt: -1 } });
    const needle = typeof q === 'string' ? q.trim().toLowerCase() : '';
    const filtered = needle
      ? rows.filter((row) => {
          const haystack = `${row.email ?? ''} ${row.displayName ?? ''}`.toLowerCase();
          return haystack.includes(needle);
        })
      : rows;
    return filtered.map(toPublicUser);
  }

  async function loadUser(id) {
    const user = await users.findById(id);
    if (!user) throw new AdminUserError(404, 'not_found', "We couldn't find that account.");
    return user;
  }

  async function suspend({ id, actor }) {
    assertAdmin(actor);
    const user = await loadUser(id);
    if (user._id === actor._id) {
      throw new AdminUserError(
        409,
        'invalid_transition',
        'You cannot suspend your own admin account.',
      );
    }
    if (user.role === 'admin') {
      throw new AdminUserError(
        409,
        'invalid_transition',
        'Admin accounts cannot be suspended from the console.',
      );
    }

    const at = now().toISOString();
    const updated = await users.update(user._id, { status: 'suspended', updatedAt: at });
    const activeSessions = await sessions.findMany({ userId: user._id });
    for (const session of activeSessions) {
      await sessions.delete(session._id);
    }

    await auditLog.insert({
      actorId: actor._id,
      action: 'user.suspend',
      targetType: 'user',
      targetId: user._id,
      summary: `Suspended account ${user.email}`,
      at,
    });

    return toPublicUser(updated);
  }

  async function restore({ id, actor }) {
    assertAdmin(actor);
    const user = await loadUser(id);
    if (user.status !== 'suspended') {
      return toPublicUser(user);
    }

    const at = now().toISOString();
    const updated = await users.update(user._id, { status: 'active', updatedAt: at });
    await auditLog.insert({
      actorId: actor._id,
      action: 'user.restore',
      targetType: 'user',
      targetId: user._id,
      summary: `Restored account ${user.email}`,
      at,
    });

    return toPublicUser(updated);
  }

  return { list, suspend, restore };
}

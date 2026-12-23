import { describe, expect, it } from 'vitest';
import { createMemoryDatabase } from '../db/memory.js';
import { createRepositories } from '../db/index.js';
import {
  SESSION_TTL_MS,
  createSession,
  findValidSession,
  revokeSession,
  revokeUserSessions,
} from './sessions.js';

function setup() {
  const repositories = createRepositories(createMemoryDatabase());
  return { repositories, sessions: repositories.sessions };
}

const NOW = new Date('2026-12-20T12:00:00.000Z');

describe('sessions', () => {
  it('stores only the hashed token and an expiry seven days out', async () => {
    const { sessions } = setup();
    const { token, session } = await createSession({ sessions, userId: 'user-1', now: () => NOW });

    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(session.tokenHash).toBeDefined();
    expect(session.tokenHash).not.toBe(token);
    expect(session.userId).toBe('user-1');
    expect(session.expiresAt).toBe(new Date(NOW.getTime() + SESSION_TTL_MS).toISOString());
    expect(SESSION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('finds a live session by its raw token', async () => {
    const { sessions } = setup();
    const { token, session } = await createSession({ sessions, userId: 'user-1', now: () => NOW });

    const found = await findValidSession({ sessions, token, now: () => NOW });

    expect(found?._id).toBe(session._id);
    expect(found?.userId).toBe('user-1');
  });

  it('returns null for an unknown or missing token', async () => {
    const { sessions } = setup();

    expect(await findValidSession({ sessions, token: 'nope', now: () => NOW })).toBeNull();
    expect(await findValidSession({ sessions, token: '', now: () => NOW })).toBeNull();
    expect(await findValidSession({ sessions, token: undefined, now: () => NOW })).toBeNull();
  });

  it('treats an expired session as invalid', async () => {
    const { sessions } = setup();
    const { token } = await createSession({ sessions, userId: 'user-1', now: () => NOW });
    const later = () => new Date(NOW.getTime() + SESSION_TTL_MS + 1);

    expect(await findValidSession({ sessions, token, now: later })).toBeNull();
  });

  it('updates lastSeenAt only when it is stale', async () => {
    const { sessions } = setup();
    const { token, session } = await createSession({ sessions, userId: 'user-1', now: () => NOW });

    expect(session.lastSeenAt).toBe(NOW.toISOString());

    const oneMinuteLater = () => new Date(NOW.getTime() + 60_000);
    await findValidSession({ sessions, token, now: oneMinuteLater });
    expect((await sessions.findById(session._id))?.lastSeenAt).toBe(NOW.toISOString());

    const twoHoursLater = () => new Date(NOW.getTime() + 2 * 60 * 60 * 1000);
    await findValidSession({ sessions, token, now: twoHoursLater });
    expect((await sessions.findById(session._id))?.lastSeenAt).toBe(twoHoursLater().toISOString());
  });

  it('revokes one session by token', async () => {
    const { sessions } = setup();
    const { token, session } = await createSession({ sessions, userId: 'user-1', now: () => NOW });

    await revokeSession({ sessions, token });

    expect(await sessions.findById(session._id)).toBeNull();
    expect(await findValidSession({ sessions, token, now: () => NOW })).toBeNull();
  });

  it('revokes every session for one user without touching others', async () => {
    const { sessions } = setup();
    await createSession({ sessions, userId: 'user-1', now: () => NOW });
    await createSession({ sessions, userId: 'user-1', now: () => NOW });
    const other = await createSession({ sessions, userId: 'user-2', now: () => NOW });

    const removed = await revokeUserSessions({ sessions, userId: 'user-1' });

    expect(removed).toBe(2);
    expect(await sessions.findOne({ userId: 'user-1' })).toBeNull();
    expect(await findValidSession({ sessions, token: other.token, now: () => NOW })).not.toBeNull();
  });
});

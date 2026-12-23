import { describe, expect, it } from 'vitest';
import { createMemoryDatabase } from '../db/memory.js';
import { createRepositories } from '../db/index.js';
import { verifyPassword } from './password.js';
import { createAdmin, seedAdmin } from './seed-admin.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');

function setup() {
  const repositories = createRepositories(createMemoryDatabase());
  return { repositories };
}

describe('seedAdmin', () => {
  it('skips when ADMIN_EMAIL or ADMIN_PASSWORD is absent', async () => {
    const { repositories } = setup();

    expect(await seedAdmin({ repositories, env: {}, now: () => NOW })).toEqual({ skipped: true });
    expect(await seedAdmin({ repositories, env: { ADMIN_EMAIL: 'admin@relooptech.co.uk' }, now: () => NOW })).toEqual({ skipped: true });
    expect(await repositories.users.count()).toBe(0);
  });

  it('creates an active admin account from the environment', async () => {
    const { repositories } = setup();
    const result = await seedAdmin({
      repositories,
      env: { ADMIN_EMAIL: 'Admin@ReLoopTech.co.uk', ADMIN_PASSWORD: 'a long admin passphrase' },
      now: () => NOW,
    });

    expect(result).toMatchObject({ skipped: false, created: true, promoted: false });
    const admin = await repositories.users.findById(result.userId);
    expect(admin).toMatchObject({
      email: 'admin@relooptech.co.uk',
      role: 'admin',
      status: 'active',
      studentStatus: 'not-student',
      displayName: 'ReLoop admin',
    });
    expect(await verifyPassword(admin.passwordHash, 'a long admin passphrase')).toBe(true);
  });

  it('is idempotent on subsequent boots', async () => {
    const { repositories } = setup();
    const env = { ADMIN_EMAIL: 'admin@relooptech.co.uk', ADMIN_PASSWORD: 'a long admin passphrase' };

    const first = await seedAdmin({ repositories, env, now: () => NOW });
    const second = await seedAdmin({ repositories, env, now: () => new Date(NOW.getTime() + 1000) });

    expect(second).toMatchObject({ skipped: false, created: false, promoted: false, userId: first.userId });
    expect(await repositories.users.count()).toBe(1);
  });

  it('promotes an existing student account without replacing its password', async () => {
    const { repositories } = setup();
    const existing = await repositories.users.insert({
      email: 'admin@relooptech.co.uk',
      displayName: 'Existing user',
      passwordHash: 'kept-hash',
      role: 'student',
      status: 'active',
      studentStatus: 'verified',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    const result = await seedAdmin({
      repositories,
      env: { ADMIN_EMAIL: 'admin@relooptech.co.uk', ADMIN_PASSWORD: 'a long admin passphrase' },
      now: () => NOW,
    });

    expect(result).toMatchObject({ skipped: false, created: false, promoted: true, userId: existing._id });
    const stored = await repositories.users.findById(existing._id);
    expect(stored.role).toBe('admin');
    expect(stored.passwordHash).toBe('kept-hash');
  });

  it('refuses a weak ADMIN_PASSWORD rather than creating a weak admin', async () => {
    const { repositories } = setup();

    await expect(
      seedAdmin({
        repositories,
        env: { ADMIN_EMAIL: 'admin@relooptech.co.uk', ADMIN_PASSWORD: 'short' },
        now: () => NOW,
      }),
    ).rejects.toThrow(/ADMIN_PASSWORD/);
    expect(await repositories.users.count()).toBe(0);
  });
});

describe('createAdmin', () => {
  it('creates a second admin on demand', async () => {
    const { repositories } = setup();
    const result = await createAdmin({
      repositories,
      email: 'ops@relooptech.co.uk',
      password: 'another long passphrase',
      displayName: 'Ops lead',
      now: () => NOW,
    });

    expect(result).toMatchObject({ created: true, promoted: false });
    const admin = await repositories.users.findById(result.userId);
    expect(admin).toMatchObject({ email: 'ops@relooptech.co.uk', role: 'admin', displayName: 'Ops lead' });
  });

  it('promotes an existing account and rejects invalid input', async () => {
    const { repositories } = setup();
    await repositories.users.insert({
      email: 'ops@relooptech.co.uk',
      passwordHash: 'existing',
      displayName: 'Ops',
      role: 'student',
      status: 'active',
      studentStatus: 'not-student',
    });

    const promoted = await createAdmin({
      repositories,
      email: 'ops@relooptech.co.uk',
      password: 'another long passphrase',
      now: () => NOW,
    });
    expect(promoted).toMatchObject({ created: false, promoted: true });

    await expect(
      createAdmin({ repositories, email: 'not-an-email', password: 'another long passphrase', now: () => NOW }),
    ).rejects.toThrow();
    await expect(
      createAdmin({ repositories, email: 'new@relooptech.co.uk', password: 'short', now: () => NOW }),
    ).rejects.toThrow();
  });
});

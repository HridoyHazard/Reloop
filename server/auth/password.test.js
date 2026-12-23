import { describe, expect, it } from 'vitest';
import { PASSWORD_HASH_OPTIONS, hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('round-trips the correct password', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(hash, 'correct horse battery staple')).toBe(true);
  });

  it('rejects the wrong password', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(await verifyPassword(hash, 'correct horse battery stapl')).toBe(false);
    expect(await verifyPassword(hash, '')).toBe(false);
  });

  it('produces a different hash each time so salts are unique', async () => {
    const first = await hashPassword('same password twice');
    const second = await hashPassword('same password twice');

    expect(first).not.toBe(second);
    expect(await verifyPassword(second, 'same password twice')).toBe(true);
  });

  it('returns false for a malformed or empty hash instead of throwing', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false);
    expect(await verifyPassword('', 'anything')).toBe(false);
    expect(await verifyPassword(null, 'anything')).toBe(false);
  });

  it('uses OWASP Argon2id parameters', () => {
    expect(PASSWORD_HASH_OPTIONS).toMatchObject({
      algorithm: 2,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  });
});

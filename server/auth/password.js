import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

/**
 * OWASP-recommended Argon2id parameters for interactive logins.
 * `algorithm: 2` is Argon2id in @node-rs/argon2.
 */
export const PASSWORD_HASH_OPTIONS = Object.freeze({
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});

const SCRYPT_PARAMS = Object.freeze({ N: 32768, r: 8, p: 1, keylen: 64 });

let argon2 = null;
try {
  argon2 = await import('@node-rs/argon2');
} catch {
  // Native module unavailable: fall back to scrypt behind the same API.
  argon2 = null;
}

/**
 * @param {string} password
 * @returns {Promise<string>} PHC-formatted hash
 */
export async function hashPassword(password) {
  if (typeof password !== 'string') {
    throw new TypeError('Password must be a string');
  }

  if (argon2) {
    return argon2.hash(password, PASSWORD_HASH_OPTIONS);
  }

  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(password.normalize('NFKC'), salt, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: 64 * 1024 * 1024,
  });
  return `$scrypt$N=${SCRYPT_PARAMS.N},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p}$${salt.toString('base64')}$${Buffer.from(derived).toString('base64')}`;
}

/**
 * Verifies a password against a stored hash. Never throws for malformed input.
 *
 * @param {unknown} hash
 * @param {unknown} password
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(hash, password) {
  if (typeof hash !== 'string' || typeof password !== 'string') return false;
  if (!hash || !password) return false;

  try {
    if (hash.startsWith('$argon2')) {
      if (!argon2) return false;
      return await argon2.verify(hash, password);
    }

    if (hash.startsWith('$scrypt$')) {
      const parts = hash.split('$');
      if (parts.length !== 5) return false;
      const [, scheme, paramText, saltText, hashText] = parts;
      if (scheme !== 'scrypt') return false;

      const params = Object.fromEntries(
        paramText.split(',').map((pair) => {
          const [key, value] = pair.split('=');
          return [key, Number(value)];
        }),
      );
      const expected = Buffer.from(hashText, 'base64');
      const derived = await scryptAsync(password.normalize('NFKC'), Buffer.from(saltText, 'base64'), expected.length, {
        N: params.N,
        r: params.r,
        p: params.p,
        maxmem: 64 * 1024 * 1024,
      });
      const actual = Buffer.from(derived);
      return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
    }

    return false;
  } catch {
    return false;
  }
}

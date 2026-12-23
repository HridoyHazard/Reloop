import crypto from 'node:crypto';

export const CSRF_COOKIE = 'reloop_csrf';
export const CSRF_HEADER = 'x-csrf-token';

/**
 * @returns {string} random double-submit token
 */
export function createCsrfToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * @param {unknown} left
 * @param {unknown} right
 * @returns {boolean}
 */
export function tokensMatch(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  if (!left || !right || left.length !== right.length) return false;
  return crypto.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

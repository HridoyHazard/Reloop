/**
 * Minimal cookie parsing and serialisation, so no extra dependency is needed.
 */

/**
 * @param {string | undefined} header raw `Cookie` header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
  const cookies = {};
  if (typeof header !== 'string' || !header) return cookies;

  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;

    const name = trimmed.slice(0, separator).trim();
    const raw = trimmed.slice(separator + 1).trim();
    if (!name) continue;

    let value;
    try {
      value = decodeURIComponent(raw);
    } catch {
      value = raw;
    }
    cookies[name] = value;
  }

  return cookies;
}

/**
 * @param {string} name
 * @param {string} value
 * @param {{
 *   maxAgeSeconds?: number,
 *   secure?: boolean,
 *   httpOnly?: boolean,
 *   sameSite?: 'Strict' | 'Lax' | 'None',
 *   path?: string,
 * }} [options]
 * @returns {string}
 */
export function serializeCookie(name, value, options = {}) {
  const {
    maxAgeSeconds,
    secure = false,
    httpOnly = true,
    sameSite = 'Lax',
    path = '/',
  } = options;

  const segments = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`];
  if (maxAgeSeconds !== undefined) {
    segments.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
  }
  if (httpOnly) segments.push('HttpOnly');
  segments.push(`SameSite=${sameSite}`);
  if (secure) segments.push('Secure');
  return segments.join('; ');
}

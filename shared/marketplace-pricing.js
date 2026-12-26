/**
 * Pricing for a peer-to-peer used-parts order.
 *
 * The seller sets the item price; ReLoop adds a flat tracked-postage rate for
 * posted orders and nothing for studio collection. The server recomputes this
 * from the stored listing, never from the request body.
 */

function postageFromEnv(fallback) {
  if (typeof process !== 'undefined' && process?.env?.POSTAGE_PENCE) {
    const parsed = Number(process.env.POSTAGE_PENCE);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  // Injected by vite.config.ts so browser totals match the server's env.
  if (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.__RELOOP_POSTAGE_PENCE__ === 'string' &&
    globalThis.__RELOOP_POSTAGE_PENCE__
  ) {
    const parsed = Number(globalThis.__RELOOP_POSTAGE_PENCE__);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  return fallback;
}

export const MARKETPLACE_POSTAGE_PENCE = postageFromEnv(349);
export const LISTING_PRICE_MIN_PENCE = 100;
export const LISTING_PRICE_MAX_PENCE = 200000;

function isPence(value) {
  return Number.isInteger(value) && value >= 0;
}

/**
 * @param {number} pence
 * @returns {boolean}
 */
export function isValidListingPrice(pence) {
  return isPence(pence) && pence >= LISTING_PRICE_MIN_PENCE && pence <= LISTING_PRICE_MAX_PENCE;
}

/**
 * @param {{ itemPence: number, fulfilment: 'collection' | 'postage' }} input
 * @returns {{
 *   itemPence: number,
 *   postagePence: number,
 *   totalPence: number,
 *   currency: 'GBP',
 * } | null}
 */
export function calculateOrderTotal(input) {
  if (!input || typeof input !== 'object') return null;

  const { itemPence, fulfilment } = input;
  if (!isPence(itemPence)) return null;

  let postagePence;
  if (fulfilment === 'collection') postagePence = 0;
  else if (fulfilment === 'postage') postagePence = MARKETPLACE_POSTAGE_PENCE;
  else return null;

  return {
    itemPence,
    postagePence,
    totalPence: itemPence + postagePence,
    currency: 'GBP',
  };
}

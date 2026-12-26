/**
 * Exchange breakdown for a ReLoop-owned part.
 *
 * The student's trade-in credit is capped at the part price: ReLoop does not pay
 * out a surplus in this prototype, so any remainder is reported explicitly rather
 * than silently absorbed. All amounts are integer pence.
 */

export const EXCHANGE_SERVICE_FEE_PENCE = 0;
function postageFromEnv(fallback) {
  if (typeof process !== 'undefined' && process?.env?.POSTAGE_PENCE) {
    const parsed = Number(process.env.POSTAGE_PENCE);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  // Vite replaces this global at build time with POSTAGE_PENCE from the
  // project's .env, keeping client previews aligned with the server total.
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

export const EXCHANGE_POSTAGE_PENCE = postageFromEnv(349);
export const PART_PRICE_MIN_PENCE = 500;
export const PART_PRICE_MAX_PENCE = 200000;

function isPence(value) {
  return Number.isInteger(value) && value >= 0;
}

/**
 * @param {number} pence
 * @returns {boolean}
 */
export function isValidPartPrice(pence) {
  return isPence(pence) && pence >= PART_PRICE_MIN_PENCE && pence <= PART_PRICE_MAX_PENCE;
}

/**
 * @param {{
 *   partPricePence: number,
 *   tradeInValuePence: number,
 *   serviceFeePence?: number,
 *   postagePence?: number,
 * }} input
 * @returns {{
 *   partPricePence: number,
 *   tradeInValuePence: number,
 *   appliedCreditPence: number,
 *   unusedCreditPence: number,
 *   serviceFeePence: number,
 *   postagePence: number,
 *   payablePence: number,
 *   currency: 'GBP',
 * } | null}
 */
export function calculateExchange(input) {
  if (!input || typeof input !== 'object') return null;

  const {
    partPricePence,
    tradeInValuePence,
    serviceFeePence = EXCHANGE_SERVICE_FEE_PENCE,
    postagePence = 0,
  } = input;

  if (!isPence(partPricePence) || !isPence(tradeInValuePence)) return null;
  if (!isPence(serviceFeePence) || !isPence(postagePence)) return null;

  const appliedCreditPence = Math.min(tradeInValuePence, partPricePence);
  const unusedCreditPence = Math.max(0, tradeInValuePence - partPricePence);
  const payablePence = Math.max(0, partPricePence - appliedCreditPence) + serviceFeePence + postagePence;

  return {
    partPricePence,
    tradeInValuePence,
    appliedCreditPence,
    unusedCreditPence,
    serviceFeePence,
    postagePence,
    payablePence,
    currency: 'GBP',
  };
}

/**
 * Indicative trade-in valuation for the parts exchange.
 *
 * This is deliberately a transparent, deterministic banding model rather than a
 * pretend appraisal. It is shown to the student as an *estimate*; the figure that
 * governs the exchange is the one an admin records after inspection.
 *
 * All amounts are integer pence.
 */

export const TRADE_IN_BASES = Object.freeze({
  phone: 6000,
  tablet: 4500,
  laptop: 9000,
  other: 3000,
});

export const CONDITION_FACTORS = Object.freeze({
  'like-new': 1,
  good: 0.75,
  fair: 0.45,
  'for-parts': 0.15,
});

export const BRAND_FACTORS = Object.freeze({
  apple: 1.15,
  samsung: 1,
  google: 1,
});

export const DEFAULT_BRAND_FACTOR = 0.9;
export const MAX_CREDIT_SHARE = 0.6;

/**
 * Age decay bands, in months. Older parts are worth less, and stop decaying
 * once they are effectively salvage.
 *
 * @param {number} ageMonths
 * @returns {number | null}
 */
export function ageFactorFor(ageMonths) {
  if (!Number.isInteger(ageMonths) || ageMonths < 0) return null;
  if (ageMonths <= 12) return 1;
  if (ageMonths <= 24) return 0.8;
  if (ageMonths <= 36) return 0.6;
  return 0.4;
}

/**
 * @param {string} brand
 * @returns {number}
 */
export function brandFactorFor(brand) {
  if (typeof brand !== 'string') return DEFAULT_BRAND_FACTOR;
  const key = brand.trim().toLowerCase();
  return BRAND_FACTORS[key] ?? DEFAULT_BRAND_FACTOR;
}

function roundToPound(pence) {
  return Math.round(pence / 100) * 100;
}

/**
 * Estimates what ReLoop would credit for a used part.
 *
 * Returns `null` for invalid input rather than throwing, matching
 * `calculateQuote` in `pricing.js`.
 *
 * @param {{
 *   category: 'phone' | 'tablet' | 'laptop' | 'other',
 *   condition: 'like-new' | 'good' | 'fair' | 'for-parts',
 *   ageMonths: number,
 *   brand: string,
 *   partPricePence: number,
 * }} input
 * @returns {{
 *   estimatePence: number,
 *   rawPence: number,
 *   capped: boolean,
 *   basePence: number,
 *   factors: { condition: number, age: number, brand: number },
 * } | null}
 */
export function estimateTradeInValue(input) {
  if (!input || typeof input !== 'object') return null;

  const { category, condition, ageMonths, brand, partPricePence } = input;

  const basePence = TRADE_IN_BASES[category];
  const conditionFactor = CONDITION_FACTORS[condition];
  const ageFactor = ageFactorFor(ageMonths);

  if (basePence === undefined || conditionFactor === undefined || ageFactor === null) return null;
  if (!Number.isInteger(partPricePence) || partPricePence < 0) return null;

  const brandFactor = brandFactorFor(brand);
  const rawPence = roundToPound(basePence * conditionFactor * ageFactor * brandFactor);
  const capPence = Math.floor(partPricePence * MAX_CREDIT_SHARE);
  const estimatePence = Math.max(0, Math.min(rawPence, capPence));

  return {
    estimatePence,
    rawPence,
    capped: rawPence > capPence,
    basePence,
    factors: {
      condition: conditionFactor,
      age: ageFactor,
      brand: brandFactor,
    },
  };
}

/**
 * "Repair or replace?" decision helper.
 *
 * When a repair quote is expensive, students should see the realistic
 * alternative: a tested ReLoop exchange part, plus an indicative trade-in
 * credit for the old part they already own. This module is pure and shared so
 * the estimator, the booking review and the tests all agree on one rule set.
 *
 * Every figure is illustrative in the same way as the repair price list: the
 * trade-in credit only becomes real after an assessor inspects the old part.
 * All amounts are integer pence.
 */
import { calculateQuote, formatGBP, getRepair } from './pricing.js';
import { EXCHANGE_POSTAGE_PENCE } from './parts-pricing.js';
import { estimateTradeInValue } from './valuation.js';

/** Repairs at or above this student/standard total are treated as expensive. */
export const EXPENSIVE_REPAIR_THRESHOLD_PENCE = 5000;

/** Representative old-part profile used for the indicative credit. */
export const REPLACE_AGE_MONTHS = 24;
export const REPLACE_CONDITION = 'good';

/**
 * Words that identify a matching exchange part for each repair kind.
 * The repair kind is the repair id without its leading category
 * (`phone-screen` -> `screen`).
 */
export const REPAIR_KIND_KEYWORDS = Object.freeze({
  screen: ['display', 'screen', 'amoled', 'oled'],
  battery: ['battery'],
  'charging-port': ['charging port'],
  'back-glass': ['rear glass', 'back glass'],
  camera: ['camera'],
  keyboard: ['keyboard', 'top case'],
  ssd: ['ssd', 'nvme'],
});

/** Short search term used to deep-link the peer marketplace. */
export const REPAIR_KIND_MARKET_TERMS = Object.freeze({
  screen: 'screen',
  battery: 'battery',
  'charging-port': 'charging',
  'back-glass': 'rear glass',
  camera: 'camera',
  keyboard: 'keyboard',
  ssd: 'ssd',
});

export const PART_CONDITION_LABELS = Object.freeze({
  new: 'New',
  refurbished: 'Refurbished',
});

/**
 * @param {string} repairId
 * @returns {string}
 */
export function repairKindFor(repairId) {
  return String(repairId ?? '')
    .split('-')
    .slice(1)
    .join('-');
}

function normaliseText(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function toPartOption(part) {
  const pricePence = Math.round(Number(part.price) * 100);
  return {
    slug: part.slug,
    title: part.title,
    category: part.category,
    brand: part.brand,
    model: part.model,
    condition: part.condition,
    spec: part.spec ?? '',
    pricePence,
  };
}

/**
 * Finds exchange parts for a repair kind, preferring the student's brand and
 * model when they are known, then the cheapest option. Never invents a part.
 *
 * @param {{ parts?: Array<object> }} partsData
 * @param {string} repairId
 * @param {{ brand?: string, model?: string }} [device]
 * @returns {Array<object>}
 */
export function matchingExchangeParts(partsData, repairId, device = {}) {
  const kind = repairKindFor(repairId);
  const keywords = REPAIR_KIND_KEYWORDS[kind];
  if (!keywords) return [];

  const category = String(repairId).split('-')[0];
  const brand = normaliseText(device.brand);
  const model = normaliseText(device.model);

  const options = (partsData?.parts ?? [])
    .filter((part) => part.category === category)
    .map(toPartOption)
    .filter((part) => {
      const haystack = `${part.title} ${part.slug}`.toLowerCase();
      return keywords.some((keyword) => haystack.includes(keyword));
    });
  if (options.length === 0) return [];

  const byPrice = (left, right) => left.pricePence - right.pricePence || left.title.localeCompare(right.title);
  // When the student's brand is known, only suggest a part that fits it.
  // A different brand's assembly is not a real alternative.
  const shortlist = brand
    ? options.filter((part) => normaliseText(part.brand) === brand)
    : options;
  if (shortlist.length === 0) return [];
  const modelPool = model
    ? shortlist.filter((part) => {
        const partModel = normaliseText(part.model);
        return partModel.includes(model) || model.includes(partModel);
      })
    : [];
  const pool = modelPool.length > 0 ? modelPool : shortlist;

  return [...pool].sort(byPrice);
}

/**
 * Builds the "repair or replace?" advice for a repair quote.
 *
 * Returns `null` when the repair is unknown or not expensive, so callers can
 * render the advice conditionally without re-checking the threshold.
 *
 * @param {{
 *   catalog: object,
 *   parts: { parts: Array<object> } | Array<object>,
 *   repairId: string,
 *   isStudent: boolean,
 *   device?: { brand?: string, model?: string },
 * }} input
 * @returns {{
 *   repairId: string,
 *   repairName: string,
 *   repairPricePence: number,
 *   standardPricePence: number,
 *   thresholdPence: number,
 *   studentDiscountApplied: boolean,
 *   part: object | null,
 *   creditPence: number,
 *   appliedCreditPence: number,
 *   netPence: number | null,
 *   postagePence: number,
 *   exchangeHref: string,
 *   partHref: string,
 *   browseHref: string,
 *   marketHref: string,
 * } | null}
 */
export function buildRepairOrReplaceAdvice(input) {
  if (!input || typeof input !== 'object') return null;
  const { catalog, parts, repairId, isStudent, device = {} } = input;

  const repair = getRepair(catalog, repairId);
  const quote = repair ? calculateQuote(catalog, repair.id, Boolean(isStudent)) : null;
  if (!repair || !quote) return null;
  if (quote.totalPence < EXPENSIVE_REPAIR_THRESHOLD_PENCE) return null;

  const partsList = Array.isArray(parts) ? parts : (parts?.parts ?? []);
  const candidates = matchingExchangeParts({ parts: partsList }, repair.id, device);
  const part = candidates[0] ?? null;

  const kind = repairKindFor(repair.id);
  const category = repair.category;
  const deviceBrand = typeof device.brand === 'string' ? device.brand.trim() : '';
  const marketTerm = REPAIR_KIND_MARKET_TERMS[kind];

  // With a matching part the credit is capped against that part's price.
  // Without one, cap against the repair price so the figure stays bounded.
  const creditCapBase = part ? part.pricePence : quote.totalPence;
  const estimate = estimateTradeInValue({
    category,
    condition: REPLACE_CONDITION,
    ageMonths: REPLACE_AGE_MONTHS,
    brand: deviceBrand,
    partPricePence: creditCapBase,
  });
  const creditPence = estimate?.estimatePence ?? 0;
  const appliedCreditPence = Math.min(creditPence, creditCapBase);
  const netPence = part ? part.pricePence - appliedCreditPence : null;

  const marketParams = new URLSearchParams({ category });
  if (marketTerm) marketParams.set('q', marketTerm);

  return {
    repairId: repair.id,
    repairName: repair.name,
    repairPricePence: quote.totalPence,
    standardPricePence: quote.basePence,
    thresholdPence: EXPENSIVE_REPAIR_THRESHOLD_PENCE,
    studentDiscountApplied: quote.studentDiscountApplied,
    part,
    creditPence,
    appliedCreditPence,
    netPence,
    postagePence: EXCHANGE_POSTAGE_PENCE,
    exchangeHref: part
      ? `/exchange/new?part=${encodeURIComponent(part.slug)}`
      : `/exchange/new?category=${encodeURIComponent(category)}&repair=${encodeURIComponent(repair.id)}`,
    partHref: part ? `/exchange/parts/${encodeURIComponent(part.slug)}` : '/exchange/parts',
    browseHref: '/exchange/parts',
    marketHref: `/market?${marketParams.toString()}`,
  };
}

/**
 * Human-readable one-liner, mainly for tests and accessible summaries.
 *
 * @param {ReturnType<typeof buildRepairOrReplaceAdvice>} advice
 * @returns {string}
 */
export function describeRepairOrReplaceAdvice(advice) {
  if (!advice) return '';
  const repair = `${advice.repairName} ${formatGBP(advice.repairPricePence)}`;
  if (!advice.part) {
    return `${repair} — or trade in your old one for an indicative ${formatGBP(advice.creditPence)} credit toward an upgrade.`;
  }
  return `${repair} — or buy a tested exchange part from ${formatGBP(advice.part.pricePence)} and trade in your old one.`;
}

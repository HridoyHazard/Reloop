import { describe, expect, it } from 'vitest';
import {
  LISTING_PRICE_MAX_PENCE,
  LISTING_PRICE_MIN_PENCE,
  MARKETPLACE_POSTAGE_PENCE,
  calculateOrderTotal,
  isValidListingPrice,
} from './marketplace-pricing.js';

describe('marketplace order total', () => {
  it('charges only the item price for studio collection', () => {
    expect(calculateOrderTotal({ itemPence: 6500, fulfilment: 'collection' })).toEqual({
      itemPence: 6500,
      postagePence: 0,
      totalPence: 6500,
      currency: 'GBP',
    });
  });

  it('adds flat tracked postage for postage orders', () => {
    expect(calculateOrderTotal({ itemPence: 6500, fulfilment: 'postage' })).toEqual({
      itemPence: 6500,
      postagePence: MARKETPLACE_POSTAGE_PENCE,
      totalPence: 6500 + MARKETPLACE_POSTAGE_PENCE,
      currency: 'GBP',
    });
  });

  it('uses a £3.49 postage rate', () => {
    expect(MARKETPLACE_POSTAGE_PENCE).toBe(349);
  });

  it('returns null for an unknown fulfilment method', () => {
    expect(calculateOrderTotal({ itemPence: 6500, fulfilment: 'drone' })).toBeNull();
    expect(calculateOrderTotal({ itemPence: 6500 })).toBeNull();
  });

  it('returns null for invalid amounts', () => {
    expect(calculateOrderTotal({ itemPence: -1, fulfilment: 'collection' })).toBeNull();
    expect(calculateOrderTotal({ itemPence: 10.5, fulfilment: 'collection' })).toBeNull();
    expect(calculateOrderTotal({ itemPence: Number.NaN, fulfilment: 'collection' })).toBeNull();
    expect(calculateOrderTotal(null)).toBeNull();
  });
});

describe('listing price bounds', () => {
  it('accepts prices inside the allowed range', () => {
    expect(isValidListingPrice(LISTING_PRICE_MIN_PENCE)).toBe(true);
    expect(isValidListingPrice(LISTING_PRICE_MAX_PENCE)).toBe(true);
    expect(isValidListingPrice(6500)).toBe(true);
  });

  it('rejects prices outside the range and non-integers', () => {
    expect(isValidListingPrice(LISTING_PRICE_MIN_PENCE - 1)).toBe(false);
    expect(isValidListingPrice(LISTING_PRICE_MAX_PENCE + 1)).toBe(false);
    expect(isValidListingPrice(10.5)).toBe(false);
    expect(isValidListingPrice(Number.NaN)).toBe(false);
  });
});

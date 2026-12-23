import { describe, expect, it } from 'vitest';
import {
  EXCHANGE_SERVICE_FEE_PENCE,
  PART_PRICE_MAX_PENCE,
  PART_PRICE_MIN_PENCE,
  calculateExchange,
  isValidPartPrice,
} from './parts-pricing.js';

describe('exchange breakdown', () => {
  it('applies credit below the part price and charges the difference', () => {
    expect(calculateExchange({ partPricePence: 20000, tradeInValuePence: 5000 })).toEqual({
      partPricePence: 20000,
      tradeInValuePence: 5000,
      appliedCreditPence: 5000,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 15000,
      currency: 'GBP',
    });
  });

  it('caps credit at the part price and reports the unused remainder', () => {
    const result = calculateExchange({ partPricePence: 10000, tradeInValuePence: 15000 });

    expect(result.appliedCreditPence).toBe(10000);
    expect(result.unusedCreditPence).toBe(5000);
    expect(result.payablePence).toBe(0);
  });

  it('charges nothing when credit exactly matches the part price', () => {
    const result = calculateExchange({ partPricePence: 10000, tradeInValuePence: 10000 });

    expect(result.appliedCreditPence).toBe(10000);
    expect(result.unusedCreditPence).toBe(0);
    expect(result.payablePence).toBe(0);
  });

  it('adds the service fee and postage to the payable amount', () => {
    const result = calculateExchange({
      partPricePence: 20000,
      tradeInValuePence: 5000,
      serviceFeePence: 500,
      postagePence: 349,
    });

    expect(result.payablePence).toBe(15849);
  });

  it('defaults the service fee to the configured constant', () => {
    const result = calculateExchange({ partPricePence: 20000, tradeInValuePence: 5000 });

    expect(result.serviceFeePence).toBe(EXCHANGE_SERVICE_FEE_PENCE);
    expect(EXCHANGE_SERVICE_FEE_PENCE).toBe(0);
  });

  it('handles a zero-value trade-in', () => {
    const result = calculateExchange({ partPricePence: 12900, tradeInValuePence: 0 });

    expect(result.appliedCreditPence).toBe(0);
    expect(result.payablePence).toBe(12900);
  });

  it('never returns a negative payable amount', () => {
    const result = calculateExchange({ partPricePence: 5000, tradeInValuePence: 9000, serviceFeePence: 0 });

    expect(result.payablePence).toBe(0);
  });

  it('returns null for negative or non-integer amounts', () => {
    expect(calculateExchange({ partPricePence: -1, tradeInValuePence: 0 })).toBeNull();
    expect(calculateExchange({ partPricePence: 100.5, tradeInValuePence: 0 })).toBeNull();
    expect(calculateExchange({ partPricePence: 1000, tradeInValuePence: -5 })).toBeNull();
    expect(calculateExchange({ partPricePence: 1000, tradeInValuePence: 10.5 })).toBeNull();
    expect(calculateExchange({ partPricePence: 1000, tradeInValuePence: 10, serviceFeePence: -1 })).toBeNull();
    expect(calculateExchange({ partPricePence: 1000, tradeInValuePence: 10, postagePence: -1 })).toBeNull();
    expect(calculateExchange({})).toBeNull();
    expect(calculateExchange(null)).toBeNull();
  });
});

describe('exchange part price bounds', () => {
  it('accepts prices inside the allowed range', () => {
    expect(isValidPartPrice(PART_PRICE_MIN_PENCE)).toBe(true);
    expect(isValidPartPrice(PART_PRICE_MAX_PENCE)).toBe(true);
    expect(isValidPartPrice(12900)).toBe(true);
  });

  it('rejects prices outside the range and non-integers', () => {
    expect(isValidPartPrice(PART_PRICE_MIN_PENCE - 1)).toBe(false);
    expect(isValidPartPrice(PART_PRICE_MAX_PENCE + 1)).toBe(false);
    expect(isValidPartPrice(99.5)).toBe(false);
    expect(isValidPartPrice(Number.NaN)).toBe(false);
  });
});

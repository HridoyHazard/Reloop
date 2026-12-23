import { describe, expect, it } from 'vitest';
import { estimateTradeInValue, ageFactorFor } from './valuation.js';

const phone = { category: 'phone', condition: 'like-new', ageMonths: 0, brand: 'samsung', partPricePence: 100000 };

describe('trade-in valuation', () => {
  it('values a like-new current phone at the category base', () => {
    expect(estimateTradeInValue(phone)?.estimatePence).toBe(6000);
  });

  it('applies each condition factor', () => {
    expect(estimateTradeInValue({ ...phone, condition: 'good' })?.estimatePence).toBe(4500);
    expect(estimateTradeInValue({ ...phone, condition: 'fair' })?.estimatePence).toBe(2700);
    expect(estimateTradeInValue({ ...phone, condition: 'for-parts' })?.estimatePence).toBe(900);
  });

  it('uses a different base per category', () => {
    expect(estimateTradeInValue({ ...phone, category: 'tablet' })?.estimatePence).toBe(4500);
    expect(estimateTradeInValue({ ...phone, category: 'laptop' })?.estimatePence).toBe(9000);
    expect(estimateTradeInValue({ ...phone, category: 'other' })?.estimatePence).toBe(3000);
  });

  it('decays value across age bands', () => {
    expect(ageFactorFor(0)).toBe(1);
    expect(ageFactorFor(12)).toBe(1);
    expect(ageFactorFor(13)).toBe(0.8);
    expect(ageFactorFor(24)).toBe(0.8);
    expect(ageFactorFor(25)).toBe(0.6);
    expect(ageFactorFor(36)).toBe(0.6);
    expect(ageFactorFor(37)).toBe(0.4);
    expect(ageFactorFor(120)).toBe(0.4);
  });

  it('multiplies the age band into the estimate', () => {
    expect(estimateTradeInValue({ ...phone, ageMonths: 13 })?.estimatePence).toBe(4800);
    expect(estimateTradeInValue({ ...phone, ageMonths: 37 })?.estimatePence).toBe(2400);
  });

  it('boosts Apple and leaves unknown brands slightly below baseline', () => {
    expect(estimateTradeInValue({ ...phone, brand: 'apple' })?.estimatePence).toBe(6900);
    expect(estimateTradeInValue({ ...phone, brand: 'nokia' })?.estimatePence).toBe(5400);
  });

  it('rounds the estimate to whole pounds', () => {
    // 9000 * 1.15 = 10350 -> nearest pound is 104
    expect(estimateTradeInValue({ ...phone, category: 'laptop', brand: 'apple' })?.estimatePence).toBe(10400);
  });

  it('caps the estimate at 60% of the target part price', () => {
    const result = estimateTradeInValue({ ...phone, partPricePence: 5000 });

    expect(result?.rawPence).toBe(6000);
    expect(result?.capped).toBe(true);
    expect(result?.estimatePence).toBe(3000);
  });

  it('reports when the estimate is not capped', () => {
    const result = estimateTradeInValue({ ...phone, partPricePence: 20000 });

    expect(result?.capped).toBe(false);
    expect(result?.estimatePence).toBe(6000);
  });

  it('never returns a negative value', () => {
    expect(estimateTradeInValue({ ...phone, partPricePence: 0 })?.estimatePence).toBe(0);
  });

  it('returns null for invalid input instead of throwing', () => {
    expect(estimateTradeInValue({ ...phone, category: 'watch' })).toBeNull();
    expect(estimateTradeInValue({ ...phone, condition: 'broken' })).toBeNull();
    expect(estimateTradeInValue({ ...phone, ageMonths: -1 })).toBeNull();
    expect(estimateTradeInValue({ ...phone, ageMonths: 1.5 })).toBeNull();
    expect(estimateTradeInValue({ ...phone, partPricePence: 199.5 })).toBeNull();
    expect(estimateTradeInValue({ ...phone, partPricePence: -1 })).toBeNull();
    expect(estimateTradeInValue(null)).toBeNull();
    expect(estimateTradeInValue(undefined)).toBeNull();
  });

  it('exposes the factors it used so the UI can explain the number', () => {
    const result = estimateTradeInValue({ ...phone, condition: 'fair', ageMonths: 30, brand: 'apple' });

    expect(result?.basePence).toBe(6000);
    expect(result?.factors).toEqual({ condition: 0.45, age: 0.6, brand: 1.15 });
  });
});

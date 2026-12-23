import { describe, expect, it } from 'vitest';
import parts from './parts.json';
import { PART_PRICE_MAX_PENCE, PART_PRICE_MIN_PENCE } from './parts-pricing.js';
import { PART_CATEGORIES, PART_STOCK_CONDITIONS } from './parts-validation.js';

describe('exchange parts catalog', () => {
  it('has at least a dozen parts across phones, laptops and tablets', () => {
    expect(parts.parts.length).toBeGreaterThanOrEqual(12);

    const categories = new Set(parts.parts.map((part) => part.category));
    expect(categories.has('phone')).toBe(true);
    expect(categories.has('laptop')).toBe(true);
    expect(categories.has('tablet')).toBe(true);
  });

  it('has unique kebab-case slugs', () => {
    const slugs = parts.parts.map((part) => part.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('keeps every price inside the exchange bounds', () => {
    for (const part of parts.parts) {
      expect(Number.isInteger(part.price)).toBe(true);
      expect(part.price * 100).toBeGreaterThanOrEqual(PART_PRICE_MIN_PENCE);
      expect(part.price * 100).toBeLessThanOrEqual(PART_PRICE_MAX_PENCE);
    }
  });

  it('uses known categories and conditions', () => {
    for (const part of parts.parts) {
      expect(PART_CATEGORIES).toContain(part.category);
      expect(PART_STOCK_CONDITIONS).toContain(part.condition);
    }
  });

  it('has integer stock and at least four featured parts', () => {
    for (const part of parts.parts) {
      expect(Number.isInteger(part.stock)).toBe(true);
      expect(part.stock).toBeGreaterThanOrEqual(0);
    }
    expect(parts.parts.filter((part) => part.featured).length).toBeGreaterThanOrEqual(4);
  });

  it('declares GBP and the flat postage rate', () => {
    expect(parts.currency).toBe('GBP');
    expect(parts.postagePence).toBe(349);
    expect(parts.exchangeServiceFeePence).toBe(0);
  });
});

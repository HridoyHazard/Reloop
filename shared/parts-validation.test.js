import { describe, expect, it } from 'vitest';
import {
  estimateSchema,
  listingSchema,
  orderCreateSchema,
  reportSchema,
  tradeInSchema,
} from './parts-validation.js';

const validListing = {
  title: 'iPhone 12 screen, genuine, light scratches',
  category: 'phone',
  brand: 'Apple',
  model: 'iPhone 12',
  condition: 'good',
  pricePence: 6500,
  description: 'Removed from a working phone after a case upgrade.',
  defects: 'Two light scratches near the top edge, shown in photo 2.',
  compatibility: 'iPhone 12 and 12 Pro',
  imageIds: ['img-1'],
};

const validTradeIn = {
  partSlug: 'iphone-13-oled-display',
  oldPart: {
    category: 'phone',
    brand: 'Samsung',
    model: 'Galaxy S20',
    condition: 'fair',
    ageMonths: 30,
    specs: '128GB, unlocked',
    defects: 'Cracked rear glass, screen and battery healthy.',
  },
  imageIds: ['img-1', 'img-2'],
  contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '07700 900123' },
  fulfilment: 'collection',
};

describe('listing schema', () => {
  it('accepts a complete listing', () => {
    expect(listingSchema.safeParse(validListing).success).toBe(true);
  });

  it('requires at least one real photo', () => {
    const result = listingSchema.safeParse({ ...validListing, imageIds: [] });

    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toMatch(/at least one photo/i);
  });

  it('refuses more than six photos', () => {
    const imageIds = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    expect(listingSchema.safeParse({ ...validListing, imageIds }).success).toBe(false);
  });

  it('rejects a price below £1 and above £2,000', () => {
    expect(listingSchema.safeParse({ ...validListing, pricePence: 99 }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, pricePence: 200001 }).success).toBe(false);
  });

  it('rejects a price with fractional pence', () => {
    expect(listingSchema.safeParse({ ...validListing, pricePence: 6500.5 }).success).toBe(false);
  });

  it('rejects an unknown condition', () => {
    expect(listingSchema.safeParse({ ...validListing, condition: 'mint' }).success).toBe(false);
  });

  it('requires a description and a disclosed-defects field', () => {
    expect(listingSchema.safeParse({ ...validListing, description: '' }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, defects: '' }).success).toBe(false);
  });
});

describe('trade-in schema', () => {
  it('accepts a complete collection trade-in', () => {
    expect(tradeInSchema.safeParse(validTradeIn).success).toBe(true);
  });

  it('requires at least one photo and at most eight', () => {
    expect(tradeInSchema.safeParse({ ...validTradeIn, imageIds: [] }).success).toBe(false);
    const nine = Array.from({ length: 9 }, (_, index) => `img-${index}`);
    expect(tradeInSchema.safeParse({ ...validTradeIn, imageIds: nine }).success).toBe(false);
  });

  it('requires an address when the handover is postal', () => {
    const result = tradeInSchema.safeParse({ ...validTradeIn, fulfilment: 'postage' });

    expect(result.success).toBe(false);
    expect(result.error.issues.some((issue) => issue.path.includes('addressLine'))).toBe(true);
  });

  it('accepts a postal trade-in with a full address', () => {
    const result = tradeInSchema.safeParse({
      ...validTradeIn,
      fulfilment: 'postage',
      addressLine: '12 Mare Street',
      postcode: 'E8 4RP',
    });

    expect(result.success).toBe(true);
  });

  it('rejects a non-student email that is not an email', () => {
    const contact = { ...validTradeIn.contact, email: 'not-an-email' };
    expect(tradeInSchema.safeParse({ ...validTradeIn, contact }).success).toBe(false);
  });

  it('rejects an age beyond 240 months', () => {
    const oldPart = { ...validTradeIn.oldPart, ageMonths: 500 };
    expect(tradeInSchema.safeParse({ ...validTradeIn, oldPart }).success).toBe(false);
  });

  it('requires a contact phone with a plausible number of digits', () => {
    for (const phone of ['-------', '1234567890123456']) {
      const contact = { ...validTradeIn.contact, phone };
      const result = tradeInSchema.safeParse({ ...validTradeIn, contact });
      expect(result.success).toBe(false);
      expect(result.error.issues.some((issue) => issue.path.includes('phone'))).toBe(true);
    }
  });
});

describe('order schema', () => {
  it('accepts collection without an address', () => {
    expect(orderCreateSchema.safeParse({ listingId: 'abc', fulfilment: 'collection' }).success).toBe(true);
  });

  it('requires an address for postage', () => {
    const result = orderCreateSchema.safeParse({ listingId: 'abc', fulfilment: 'postage' });

    expect(result.success).toBe(false);
    expect(result.error.issues.some((issue) => issue.path.includes('postcode'))).toBe(true);
  });
});

describe('estimate schema', () => {
  it('accepts the four valuation inputs', () => {
    const result = estimateSchema.safeParse({
      category: 'phone',
      condition: 'good',
      ageMonths: 24,
      brand: 'Apple',
      partPricePence: 12900,
    });

    expect(result.success).toBe(true);
  });

  it('rejects a missing category', () => {
    expect(
      estimateSchema.safeParse({ condition: 'good', ageMonths: 24, brand: 'Apple', partPricePence: 12900 }).success,
    ).toBe(false);
  });
});

describe('report schema', () => {
  it('accepts a known reason with details', () => {
    expect(
      reportSchema.safeParse({ reason: 'misleading', details: 'The photo is not of the actual part.' }).success,
    ).toBe(true);
  });

  it('rejects an unknown reason', () => {
    expect(reportSchema.safeParse({ reason: 'i-dont-like-it', details: 'nope' }).success).toBe(false);
  });
});

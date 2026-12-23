import type { ExchangePricing, Part, TradeIn } from '../../types';

export function makePart(overrides: Partial<Part> = {}): Part {
  return {
    id: 'part-iphone-13-display',
    slug: 'iphone-13-oled-display',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 13',
    title: 'iPhone 13 OLED display assembly',
    condition: 'new',
    spec: 'Genuine-grade OLED with pre-fitted adhesive and earpiece mesh.',
    pricePence: 12900,
    stock: 4,
    featured: true,
    active: true,
    imageIds: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function makePricing(overrides: Partial<ExchangePricing> = {}): ExchangePricing {
  return {
    partPricePence: 12900,
    tradeInValuePence: 4100,
    appliedCreditPence: 4100,
    unusedCreditPence: 0,
    serviceFeePence: 0,
    postagePence: 0,
    payablePence: 8800,
    currency: 'GBP',
    ...overrides,
  };
}

export function makeTradeIn(overrides: Partial<TradeIn> = {}): TradeIn {
  const createdAt = '2026-12-20T12:00:00.000Z';
  return {
    id: 'req-1',
    reference: 'EX-1234ABCD',
    userId: 'u-1',
    partId: 'part-iphone-13-display',
    partSlug: 'iphone-13-oled-display',
    oldPart: {
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      ageMonths: 24,
      specs: '128GB',
      defects: 'Small hairline crack in the top corner.',
    },
    imageIds: ['img-1'],
    contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '07700 900123' },
    fulfilment: 'collection',
    address: null,
    estimatePence: 4100,
    valuation: null,
    pricing: makePricing(),
    status: 'pending',
    payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
    history: [{ status: 'pending', at: createdAt, by: 'u-1', note: 'Request submitted' }],
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

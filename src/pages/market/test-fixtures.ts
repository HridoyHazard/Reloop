import type { Listing, Order } from '../../types';

export function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 'l-1',
    sellerId: 'u-seller',
    title: 'iPhone 13 OLED screen',
    description: 'Genuine pull, tested before removal.',
    defects: 'Small scratch on the top edge.',
    compatibility: 'iPhone 13',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 13',
    condition: 'good',
    pricePence: 8500,
    imageIds: ['img-1'],
    status: 'active',
    moderation: { state: 'none', reason: null, by: null, at: null },
    views: 3,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    publishedAt: '2026-12-20T10:00:00.000Z',
    seller: {
      id: 'u-seller',
      displayName: 'Sam Seller',
      memberSince: '2026-09-01T00:00:00.000Z',
      studentStatus: 'verified',
    },
    ...overrides,
  };
}

export function makeOrder(overrides: Partial<Order> = {}): Order {
  const createdAt = '2026-12-24T10:00:00.000Z';
  return {
    id: 'ord-1',
    reference: 'OR-1234ABCD',
    listingId: 'l-1',
    buyerId: 'u-buyer',
    sellerId: 'u-seller',
    item: {
      title: 'iPhone 13 OLED screen',
      pricePence: 8500,
      condition: 'good',
      imageId: 'img-1',
    },
    amount: { itemPence: 8500, postagePence: 0, totalPence: 8500, currency: 'GBP' },
    fulfilment: 'collection',
    address: null,
    status: 'pending_payment',
    payment: {
      provider: 'recorded',
      sessionId: null,
      paymentIntentId: null,
      status: 'unpaid',
      paidAt: null,
    },
    payout: { status: 'held', amountPence: 8500, releasedAt: null },
    history: [{ status: 'pending_payment', at: createdAt, by: 'u-buyer', note: 'Order created' }],
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

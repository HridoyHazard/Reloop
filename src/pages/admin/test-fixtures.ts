import type { AdminUser, Report, TradeIn } from '../../types';

export function makeAdminTradeIn(overrides: Partial<TradeIn> = {}): TradeIn {
  const createdAt = '2026-12-20T12:00:00.000Z';
  return {
    id: 't-1',
    reference: 'EX-1234ABCD',
    userId: 'u-student',
    partId: 'part-1',
    partSlug: 'iphone-13-oled-display',
    oldPart: {
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 11',
      condition: 'good',
      ageMonths: 24,
      specs: '64GB',
      defects: 'Light scratches on the back glass.',
    },
    imageIds: ['img-1'],
    contact: { name: 'Ada Student', email: 'ada@ucl.ac.uk', phone: '07700900123' },
    fulfilment: 'collection',
    address: null,
    estimatePence: 4100,
    valuation: null,
    pricing: {
      partPricePence: 12900,
      tradeInValuePence: 0,
      appliedCreditPence: 0,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 12900,
      currency: 'GBP',
    },
    status: 'under_review',
    payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
    history: [
      { status: 'pending', at: createdAt, by: 'u-student', note: 'Request submitted' },
      {
        status: 'under_review',
        at: '2026-12-21T09:00:00.000Z',
        by: 'admin-1',
        note: 'Review started',
      },
    ],
    createdAt,
    updatedAt: createdAt,
    student: {
      id: 'u-student',
      displayName: 'Ada Student',
      email: 'ada@ucl.ac.uk',
      studentStatus: 'verified',
    },
    ...overrides,
  };
}

export function makeAdminReport(overrides: Partial<Report> = {}): Report {
  return {
    id: 'rep-1234',
    targetType: 'listing',
    targetId: 'l-1',
    reporterId: 'u-buyer',
    reason: 'misleading',
    details: 'The photos are not of the actual part.',
    status: 'open',
    createdAt: '2026-12-22T10:00:00.000Z',
    resolvedBy: null,
    resolvedAt: null,
    resolution: null,
    target: {
      id: 'l-1',
      title: 'iPhone 13 OLED screen',
      sellerId: 'u-seller',
      status: 'active',
      pricePence: 8500,
    },
    reporter: {
      id: 'u-buyer',
      displayName: 'Alex Buyer',
      email: 'buyer@ucl.ac.uk',
    },
    ...overrides,
  };
}

export function makeAdminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 'u-1',
    email: 'ada@ucl.ac.uk',
    displayName: 'Ada Student',
    role: 'student',
    status: 'active',
    studentStatus: 'verified',
    phone: null,
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-01T10:00:00.000Z',
    lastLoginAt: null,
    ...overrides,
  };
}

import { describe, expect, it } from 'vitest';
import {
  buyerOrderGuidance,
  orderHistoryLabel,
  orderStatusLabel,
  orderStatusTone,
  paymentLedgerStatusLabel,
  paymentLedgerStatusTone,
  paymentProviderLabel,
  paymentStatusLabel,
  paymentStatusTone,
  payoutStatusLabel,
  payoutStatusTone,
} from './orders';

describe('order presentation helpers', () => {
  it('labels and tones order, payment and payout states', () => {
    expect(orderStatusLabel('pending_payment')).toBe('Pending payment');
    expect(orderStatusLabel('paid')).toBe('Paid');
    expect(orderStatusLabel('completed')).toBe('Completed');
    expect(orderStatusTone('pending_payment')).toBe('mp-badge--warning');
    expect(orderStatusTone('completed')).toBe('mp-badge--dark');
    expect(orderHistoryLabel('paid')).toBe('Payment received');
    expect(orderHistoryLabel('received')).toBe('Received');

    expect(paymentStatusLabel('unpaid')).toBe('Unpaid');
    expect(paymentStatusTone('paid')).toBe('mp-badge--success');
    expect(payoutStatusLabel('held')).toBe('Held until receipt is confirmed');
    expect(payoutStatusLabel('released')).toBe('Released');
    expect(payoutStatusLabel('void')).toBe('Void');
    expect(payoutStatusTone('released')).toBe('mp-badge--success');

    expect(paymentProviderLabel(null)).toBe('Not started');
    expect(paymentProviderLabel('recorded')).toBe('Recorded by the studio');
    expect(paymentProviderLabel('stripe')).toBe('Card (Stripe)');
    expect(paymentProviderLabel('none')).toBe('No payment needed');
    expect(paymentProviderLabel('other')).toBe('other');

    expect(paymentLedgerStatusLabel('paid')).toBe('Paid');
    expect(paymentLedgerStatusLabel('payout_released')).toBe('Payout released');
    expect(paymentLedgerStatusTone('paid')).toBe('mp-badge--success');
  });

  it('returns buyer guidance for the current order state', () => {
    const base = {
      id: 'ord-1',
      reference: 'OR-1234ABCD',
      listingId: 'l-1',
      buyerId: 'u-buyer',
      sellerId: 'u-seller',
      item: { title: 'Part', pricePence: 5000, condition: 'good' as const, imageId: null },
      amount: { itemPence: 5000, postagePence: 0, totalPence: 5000, currency: 'GBP' },
      fulfilment: 'collection' as const,
      address: null,
      payment: {
        provider: null as string | null,
        sessionId: null,
        paymentIntentId: null,
        status: 'unpaid' as const,
        paidAt: null,
      },
      payout: { status: 'held' as const, amountPence: 5000, releasedAt: null },
      history: [],
      createdAt: '2026-12-24T10:00:00.000Z',
      updatedAt: '2026-12-24T10:00:00.000Z',
    };

    expect(
      buyerOrderGuidance({
        ...base,
        status: 'pending_payment',
        payment: { ...base.payment, provider: 'recorded' },
      }),
    ).toMatch(/Pay on collection/);
    expect(buyerOrderGuidance({ ...base, status: 'paid' })).toMatch(/Confirm receipt/);
    expect(buyerOrderGuidance({ ...base, status: 'completed' })).toMatch(/Order complete/);
    expect(buyerOrderGuidance({ ...base, status: 'cancelled' })).toMatch(/cancelled/);
    expect(buyerOrderGuidance({ ...base, status: 'refunded' })).toMatch(/refunded/);
    expect(buyerOrderGuidance({ ...base, status: 'disputed' })).toMatch(/reviewed/);
  });
});

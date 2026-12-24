import type { Order, OrderStatus } from '../types';

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'Pending payment',
  paid: 'Paid',
  dispatched: 'Dispatched',
  received: 'Received',
  completed: 'Completed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  disputed: 'Disputed',
};

const ORDER_STATUS_TONES: Record<OrderStatus, string> = {
  pending_payment: 'mp-badge--warning',
  paid: 'mp-badge--success',
  dispatched: 'mp-badge--info',
  received: 'mp-badge--info',
  completed: 'mp-badge--dark',
  cancelled: 'mp-badge--neutral',
  refunded: 'mp-badge--neutral',
  disputed: 'mp-badge--danger',
};

export function orderStatusLabel(status: OrderStatus | string): string {
  return ORDER_STATUS_LABELS[status as OrderStatus] ?? status;
}

export function orderStatusTone(status: OrderStatus | string): string {
  return ORDER_STATUS_TONES[status as OrderStatus] ?? 'mp-badge--neutral';
}

export function orderHistoryLabel(status: OrderStatus | 'paid' | string): string {
  if (status === 'paid') return 'Payment received';
  return orderStatusLabel(status);
}

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Unpaid',
  pending: 'Pending',
  paid: 'Paid',
};

const PAYMENT_STATUS_TONES: Record<string, string> = {
  unpaid: 'mp-badge--warning',
  pending: 'mp-badge--info',
  paid: 'mp-badge--success',
};

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABELS[status] ?? status;
}

export function paymentStatusTone(status: string): string {
  return PAYMENT_STATUS_TONES[status] ?? 'mp-badge--neutral';
}

export function payoutStatusLabel(status: string): string {
  if (status === 'held') return 'Held until receipt is confirmed';
  if (status === 'released') return 'Released';
  if (status === 'void') return 'Void';
  return status;
}

export function payoutStatusTone(status: string): string {
  if (status === 'released') return 'mp-badge--success';
  if (status === 'held') return 'mp-badge--warning';
  return 'mp-badge--neutral';
}

export function paymentProviderLabel(provider: string | null | undefined): string {
  if (!provider) return 'Not started';
  if (provider === 'recorded') return 'Recorded by the studio';
  if (provider === 'stripe') return 'Card (Stripe)';
  if (provider === 'none') return 'No payment needed';
  return provider;
}

export function paymentLedgerStatusLabel(status: string): string {
  if (status === 'paid') return 'Paid';
  if (status === 'payout_released') return 'Payout released';
  return status;
}

export function paymentLedgerStatusTone(status: string): string {
  if (status === 'paid') return 'mp-badge--success';
  if (status === 'payout_released') return 'mp-badge--info';
  return 'mp-badge--neutral';
}

/** Human order phrase for the buyer's next step. */
export function buyerOrderGuidance(order: Order): string {
  if (order.status === 'pending_payment') {
    return order.payment.provider === 'recorded'
      ? 'Pay on collection — an admin will mark this paid once you have paid the ReLoop studio.'
      : 'Complete payment to reserve this part. If you have just paid, refresh in a moment.';
  }
  if (order.status === 'paid') {
    return 'Confirm receipt once you have the part. That completes the order and releases the seller’s payout.';
  }
  if (order.status === 'completed') {
    return 'Order complete. The seller’s payout has been released.';
  }
  if (order.status === 'cancelled') {
    return 'This order was cancelled. Nothing has been charged and the listing was released back to the marketplace.';
  }
  if (order.status === 'refunded') {
    return 'This order was refunded. Nothing further is due.';
  }
  if (order.status === 'disputed') {
    return 'This order is being reviewed by the ReLoop team.';
  }
  return `Order status: ${orderStatusLabel(order.status)}.`;
}

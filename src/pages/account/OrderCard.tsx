import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  CircleAlert,
  Clock,
  PackageSearch,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { Order } from '../../types';
import { cancelOrder, confirmOrderReceived } from '../../lib/api-orders';
import { ApiError } from '../../lib/api';
import { formatDateOnly, formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { fulfilmentLabel } from '../../lib/exchange';
import {
  buyerOrderGuidance,
  orderHistoryLabel,
  orderStatusLabel,
  orderStatusTone,
  paymentProviderLabel,
  paymentStatusLabel,
  paymentStatusTone,
  payoutStatusLabel,
  payoutStatusTone,
} from '../../lib/orders';
import { ConditionBadge, conditionLabel } from '../../components/parts/ConditionBadge';
import { StatusTimeline, type TimelineEntry } from '../../components/parts/StatusTimeline';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';

interface OrderCardProps {
  order: Order;
  role: 'buyer' | 'seller';
  onUpdated: (order: Order) => void;
  onReload?: () => void;
}

function timelineFor(order: Order): TimelineEntry[] {
  const history = order.history ?? [];
  const terminal = order.status === 'completed' || order.status === 'cancelled' || order.status === 'refunded';
  return history.map((entry, index) => {
    const isLast = index === history.length - 1;
    let state: TimelineEntry['state'] = 'done';
    if (entry.status === 'cancelled' || entry.status === 'refunded' || entry.status === 'disputed') {
      state = 'danger';
    } else if (isLast && !terminal) {
      state = 'current';
    }
    return {
      id: `${entry.status}-${index}-${entry.at}`,
      title: orderHistoryLabel(entry.status),
      meta: formatDateTime(entry.at),
      note: entry.note,
      state,
    };
  });
}

function buyerNoticeTone(order: Order): string {
  if (order.status === 'pending_payment') return 'mp-notice--warning';
  if (order.status === 'paid') return 'mp-notice--info';
  if (order.status === 'completed') return 'mp-notice--success';
  if (order.status === 'disputed') return 'mp-notice--danger';
  return 'mp-notice--info';
}

function BuyerNotice({ order }: { order: Order }) {
  if (order.status === 'pending_payment' && order.payment.provider === 'recorded') {
    return (
      <div className="mp-notice mp-notice--warning" role="status">
        <Banknote size={19} aria-hidden="true" />
        <div className="mp-stack mp-stack--tight">
          <p>
            <strong>Pay on collection — an admin will mark this paid.</strong>
          </p>
          <p>
            Order reference {order.reference}. Pay {formatMoney(order.amount.totalPence)} at the
            ReLoop studio when you collect, quoting reference {order.reference}. An admin will
            record the payment against this order.
          </p>
          <p>
            <Link to="/account/payments">View payment history</Link>
          </p>
        </div>
      </div>
    );
  }

  const Icon =
    order.status === 'completed'
      ? CheckCircle2
      : order.status === 'paid'
        ? PackageSearch
        : order.status === 'disputed'
          ? XCircle
          : Clock;

  return (
    <div className={`mp-notice ${buyerNoticeTone(order)}`} role="status">
      <Icon size={19} aria-hidden="true" />
      <span>{buyerOrderGuidance(order)}</span>
    </div>
  );
}

function SellerNotice({ order }: { order: Order }) {
  if (order.status === 'pending_payment') {
    return (
      <div className="mp-notice mp-notice--info" role="status">
        <Clock size={19} aria-hidden="true" />
        <span>
          Waiting for the buyer to pay. We will notify you when the payment is recorded against
          order {order.reference}.
        </span>
      </div>
    );
  }
  if (order.status === 'paid') {
    return (
      <div className="mp-notice mp-notice--info" role="status">
        <ShieldCheck size={19} aria-hidden="true" />
        <span>
          Paid — hand over the part. ReLoop holds the funds until the buyer confirms receipt, then
          releases your {formatMoney(order.payout.amountPence)} payout.
        </span>
      </div>
    );
  }
  if (order.status === 'completed') {
    return (
      <div className="mp-notice mp-notice--success" role="status">
        <CheckCircle2 size={19} aria-hidden="true" />
        <span>
          Order complete. Your payout of {formatMoney(order.payout.amountPence)} has been released
          {order.payout.releasedAt ? ` on ${formatDateOnly(order.payout.releasedAt)}` : ''}.
        </span>
      </div>
    );
  }
  if (order.status === 'cancelled') {
    return (
      <div className="mp-notice mp-notice--info" role="status">
        <Clock size={19} aria-hidden="true" />
        <span>
          The buyer cancelled this order. The listing returned to your account and no payout is due.
        </span>
      </div>
    );
  }
  return (
    <div className="mp-notice mp-notice--info" role="status">
      <CircleAlert size={19} aria-hidden="true" />
      <span>Order status: {orderStatusLabel(order.status)}.</span>
    </div>
  );
}

export function OrderCard({ order, role, onUpdated, onReload }: OrderCardProps) {
  const [dialog, setDialog] = useState<'received' | 'cancel' | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleAction() {
    if (!dialog) return;
    setBusy(true);
    setDialogError(null);
    const action =
      dialog === 'received' ? confirmOrderReceived(order.id) : cancelOrder(order.id);
    action
      .then((updated) => {
        const actionType = dialog;
        setDialog(null);
        setError(null);
        setNotice(
          actionType === 'received'
            ? `Receipt confirmed for order ${updated.reference}. The seller's payout has been released.`
            : `Order ${updated.reference} was cancelled. Nothing has been charged.`,
        );
        onUpdated(updated);
      })
      .catch((cause: unknown) => {
        if (cause instanceof ApiError) {
          if (cause.status === 409 || cause.status === 404) {
            setDialog(null);
            setDialogError(null);
            setError(cause.message);
            onReload?.();
            return;
          }
          setDialogError(cause.message);
          return;
        }
        setDialogError(
          dialog === 'received'
            ? 'We could not confirm receipt. Check your connection and try again.'
            : 'We could not cancel this order. Check your connection and try again.',
        );
      })
      .finally(() => {
        setBusy(false);
      });
  }

  const canConfirmReceipt = role === 'buyer' && order.status === 'paid';
  const canCancel = role === 'buyer' && order.status === 'pending_payment' && order.payment.status !== 'paid';

  return (
    <article className="dash__panel" aria-labelledby={`order-${order.id}-title`}>
      <div className="dash__section-head">
        <div>
          <p className="eyebrow">
            Order {order.reference} <span aria-hidden="true">·</span> {formatDateOnly(order.createdAt)}
          </p>
          <h2 id={`order-${order.id}-title`}>{order.item.title}</h2>
        </div>
        <div className="listing-detail__meta">
          <span className={`mp-badge ${orderStatusTone(order.status)}`}>
            {orderStatusLabel(order.status)}
          </span>
          <span className={`mp-badge ${paymentStatusTone(order.payment.status)}`}>
            Payment: {paymentStatusLabel(order.payment.status)}
          </span>
        </div>
      </div>

      {notice ? (
        <div className="mp-notice mp-notice--success" role="status">
          <CheckCircle2 size={19} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {error ? (
        <div className="inline-alert inline-alert--error" role="alert">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <p>{error}</p>
          </div>
        </div>
      ) : null}

      <div className="mp-stack">
        <dl className="mp-definition">
          <div className="mp-definition__row">
            <dt>Item</dt>
            <dd>
              {order.item.title}{' '}
              <ConditionBadge condition={order.item.condition} />
              <span className="visually-hidden">{conditionLabel(order.item.condition)}</span>
            </dd>
          </div>
          <div className="mp-definition__row">
            <dt>Price</dt>
            <dd>
              {formatMoney(order.item.pricePence)}
              {order.amount.postagePence > 0
                ? ` + ${formatMoney(order.amount.postagePence)} tracked postage`
                : ' · collection free'}
            </dd>
          </div>
          <div className="mp-definition__row">
            <dt>Total</dt>
            <dd>
              <strong>{formatMoney(order.amount.totalPence)}</strong>
            </dd>
          </div>
          <div className="mp-definition__row">
            <dt>Fulfilment</dt>
            <dd>{fulfilmentLabel(order.fulfilment)}</dd>
          </div>
          {order.address ? (
            <div className="mp-definition__row">
              <dt>Address</dt>
              <dd>
                {order.address.addressLine}, {order.address.postcode}
              </dd>
            </div>
          ) : null}
          <div className="mp-definition__row">
            <dt>Payment</dt>
            <dd>
              {paymentStatusLabel(order.payment.status)} · {paymentProviderLabel(order.payment.provider)}
              {order.payment.paidAt ? ` · ${formatDateOnly(order.payment.paidAt)}` : ''}
            </dd>
          </div>
          {role === 'seller' ? (
            <div className="mp-definition__row">
              <dt>Payout</dt>
              <dd>
                <span className={`mp-badge ${payoutStatusTone(order.payout.status)}`}>
                  {payoutStatusLabel(order.payout.status)}
                </span>{' '}
                {formatMoney(order.payout.amountPence)}
                {order.payout.releasedAt ? ` · released ${formatDateOnly(order.payout.releasedAt)}` : ''}
              </dd>
            </div>
          ) : null}
          {order.buyer ? (
            <div className="mp-definition__row">
              <dt>Buyer</dt>
              <dd>
                {order.buyer.displayName} ({order.buyer.email})
              </dd>
            </div>
          ) : null}
          {order.seller ? (
            <div className="mp-definition__row">
              <dt>Seller</dt>
              <dd>
                {order.seller.displayName} ({order.seller.email})
              </dd>
            </div>
          ) : null}
        </dl>

        {role === 'buyer' ? <BuyerNotice order={order} /> : <SellerNotice order={order} />}

        {order.history.length > 0 ? (
          <StatusTimeline entries={timelineFor(order)} ariaLabel={`Order ${order.reference} history`} />
        ) : null}

        {canConfirmReceipt || canCancel ? (
          <div className="mp-actions">
            {canConfirmReceipt ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setDialogError(null);
                  setNotice(null);
                  setError(null);
                  setDialog('received');
                }}
              >
                <CheckCircle2 size={18} aria-hidden="true" />
                Confirm receipt
              </button>
            ) : null}
            {canCancel ? (
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => {
                  setDialogError(null);
                  setNotice(null);
                  setError(null);
                  setDialog('cancel');
                }}
              >
                Cancel order
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={dialog !== null}
        title={
          dialog === 'received'
            ? `Confirm you received "${order.item.title}"?`
            : `Cancel order ${order.reference}?`
        }
        description={
          dialog === 'received'
            ? `This completes order ${order.reference} and releases the seller's payout. Only confirm once you have the part.`
            : 'This releases the listing back to the marketplace. Nothing has been charged.'
        }
        confirmLabel={dialog === 'received' ? 'Confirm receipt' : 'Cancel order'}
        cancelLabel={dialog === 'received' ? 'Not yet' : 'Keep order'}
        tone={dialog === 'received' ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={handleAction}
        onCancel={() => {
          if (!busy) {
            setDialog(null);
            setDialogError(null);
          }
        }}
      >
        {dialogError ? (
          <p className="field__error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{dialogError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </article>
  );
}

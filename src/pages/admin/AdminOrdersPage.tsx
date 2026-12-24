import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, PackageSearch, RefreshCw } from 'lucide-react';
import type { Order, OrderStatus } from '../../types';
import {
  listAdminOrders,
  markAdminOrderPaid,
} from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import { formatDateOnly } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { fulfilmentLabel } from '../../lib/exchange';
import {
  orderStatusLabel,
  orderStatusTone,
  paymentProviderLabel,
  paymentStatusLabel,
  paymentStatusTone,
  payoutStatusLabel,
  payoutStatusTone,
} from '../../lib/orders';
import { useResource } from '../../lib/useResource';
import { TextField } from '../../components/Field';
import { EmptyState } from '../../components/parts/EmptyState';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';

const STATUS_OPTIONS: OrderStatus[] = [
  'pending_payment',
  'paid',
  'dispatched',
  'received',
  'completed',
  'cancelled',
  'refunded',
  'disputed',
];

export function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status') ?? '';
  const status = STATUS_OPTIONS.includes(rawStatus as OrderStatus) ? rawStatus : '';

  const resource = useResource<Order[]>(
    `admin-orders|${status}`,
    () => listAdminOrders(status || undefined),
    "We couldn't load orders. Check your connection and try again.",
  );
  const orders = resource.data;

  const [payTarget, setPayTarget] = useState<Order | null>(null);
  const [note, setNote] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function changeStatus(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('status', value);
    else next.delete('status');
    setSearchParams(next, { replace: true });
  }

  function openPayDialog(order: Order) {
    setPayTarget(order);
    setNote('');
    setDialogError(null);
    setNotice(null);
    setActionError(null);
  }

  function handleMarkPaid() {
    if (!payTarget) return;
    const target = payTarget;
    setBusy(true);
    setDialogError(null);
    markAdminOrderPaid(target.id, note.trim())
      .then((updated) => {
        resource.setData((previous) =>
          previous ? previous.map((order) => (order.id === updated.id ? updated : order)) : previous,
        );
        setPayTarget(null);
        setNote('');
        setActionError(null);
        setNotice(
          `Payment recorded for order ${updated.reference}. The buyer and seller have been notified.`,
        );
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 409 || error.status === 404) {
            setPayTarget(null);
            setActionError(error.message);
            resource.retry();
            return;
          }
          setDialogError(error.message);
          return;
        }
        setDialogError('We could not record this payment. Check your connection and try again.');
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <>
      <section className="dash__panel" aria-labelledby="admin-orders-title">
        <div className="dash__section-head">
          <h2 id="admin-orders-title">Orders</h2>
          <label className="filter-bar__group market-toolbar__sort">
            <span className="filter-bar__label">Filter by status</span>
            <select
              className="mp-select"
              aria-label="Filter orders by status"
              value={status}
              onChange={(event) => changeStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {orderStatusLabel(option)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="mp-price-note">
          In recorded-payment mode, mark an order as paid only after you have received the cleared
          balance. Both the buyer and seller are notified and the payment is written to the ledger.
        </p>

        <div className="mp-stack">
          {notice ? (
            <div className="mp-notice mp-notice--success" role="status">
              <CheckCircle2 size={19} aria-hidden="true" />
              <span>{notice}</span>
            </div>
          ) : null}

          {actionError ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>{actionError}</p>
                <button
                  type="button"
                  className="inline-alert__action"
                  onClick={() => setActionError(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}

          {resource.loading ? (
            <p className="muted" role="status" aria-busy="true">
              Loading orders…
            </p>
          ) : null}

          {resource.error ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>{resource.error}</p>
                <button type="button" className="inline-alert__action" onClick={resource.retry}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {orders && orders.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title={status ? 'No orders with that status' : 'No orders yet'}
              description={
                status
                  ? 'Try another status filter to see the rest of the orders.'
                  : 'When a buyer reserves a used part an order appears here with its payment and payout state.'
              }
              action={
                status ? (
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => changeStatus('')}
                  >
                    Show all statuses
                  </button>
                ) : (
                  <Link to="/admin" className="btn btn--outline">
                    Admin overview
                  </Link>
                )
              }
            />
          ) : null}

          {orders && orders.length > 0 ? (
            <div className="mp-table-wrap">
              <table className="mp-table">
                <caption className="visually-hidden">Marketplace orders and payment state</caption>
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Item</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Payment</th>
                    <th scope="col">Status</th>
                    <th scope="col">Payout</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const canMarkPaid =
                      order.status === 'pending_payment' && order.payment.status !== 'paid';
                    return (
                      <tr key={order.id}>
                        <td>
                          <strong>{order.reference}</strong>
                          <div className="muted">{formatDateOnly(order.createdAt)}</div>
                          <div className="muted">
                            Buyer: {order.buyer?.displayName ?? order.buyerId}
                          </div>
                          <div className="muted">
                            Seller: {order.seller?.displayName ?? order.sellerId}
                          </div>
                        </td>
                        <td>
                          {order.item.title}
                          <div className="muted">
                            {fulfilmentLabel(order.fulfilment)}
                            {order.address
                              ? ` · ${order.address.addressLine}, ${order.address.postcode}`
                              : ''}
                          </div>
                        </td>
                        <td>
                          <strong>{formatMoney(order.amount.totalPence)}</strong>
                          <div className="muted">
                            {formatMoney(order.amount.itemPence)} item
                            {order.amount.postagePence > 0
                              ? ` + ${formatMoney(order.amount.postagePence)} postage`
                              : ' · collection'}
                          </div>
                        </td>
                        <td>
                          <span className={`mp-badge ${paymentStatusTone(order.payment.status)}`}>
                            {paymentStatusLabel(order.payment.status)}
                          </span>
                          <div className="muted">
                            {paymentProviderLabel(order.payment.provider)}
                            {order.payment.paidAt
                              ? ` · ${formatDateOnly(order.payment.paidAt)}`
                              : ''}
                          </div>
                        </td>
                        <td>
                          <span className={`mp-badge ${orderStatusTone(order.status)}`}>
                            {orderStatusLabel(order.status)}
                          </span>
                        </td>
                        <td>
                          <span className={`mp-badge ${payoutStatusTone(order.payout.status)}`}>
                            {payoutStatusLabel(order.payout.status)}
                          </span>
                          <div className="muted">
                            {formatMoney(order.payout.amountPence)}
                            {order.payout.releasedAt
                              ? ` · ${formatDateOnly(order.payout.releasedAt)}`
                              : ''}
                          </div>
                        </td>
                        <td>
                          <div className="mp-table__actions">
                            {canMarkPaid ? (
                              <button
                                type="button"
                                className="btn btn--primary btn--sm"
                                onClick={() => openPayDialog(order)}
                              >
                                Mark as paid
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>

      <ConfirmDialog
        open={payTarget !== null}
        title={payTarget ? `Mark order ${payTarget.reference} as paid?` : 'Record payment'}
        description={
          payTarget
            ? `This records ${formatMoney(payTarget.amount.totalPence)} as received from the buyer. Only do this once the payment has cleared.`
            : ''
        }
        confirmLabel="Mark as paid"
        cancelLabel="Cancel"
        tone="primary"
        busy={busy}
        onConfirm={handleMarkPaid}
        onCancel={() => {
          if (!busy) {
            setPayTarget(null);
            setNote('');
            setDialogError(null);
          }
        }}
      >
        <TextField
          id="field-paymentNote"
          label="Payment note (optional)"
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setDialogError(null);
          }}
          error={dialogError ?? undefined}
          hint="For example: cash on collection, receipt number or bank reference."
          maxLength={500}
          optional
        />
      </ConfirmDialog>
    </>
  );
}

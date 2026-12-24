import { Link } from 'react-router-dom';
import { CircleAlert, RefreshCw, ReceiptText } from 'lucide-react';
import type { PaymentLedgerEntry } from '../../types';
import { getAccountPayments } from '../../lib/api-account';
import { formatDateOnly } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import {
  paymentLedgerStatusLabel,
  paymentLedgerStatusTone,
  paymentProviderLabel,
} from '../../lib/orders';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';

export function AccountPaymentsPage() {
  const resource = useResource<PaymentLedgerEntry[]>(
    'account-payments',
    getAccountPayments,
    "We couldn't load your payment history. Check your connection and try again.",
  );
  const payments = resource.data;

  return (
    <section className="dash__panel" aria-labelledby="account-payments-title">
      <div className="dash__section-head">
        <h2 id="account-payments-title">Payment ledger</h2>
        <Link to="/account" className="dash__link">
          Account overview
        </Link>
      </div>

      {resource.loading ? (
        <p className="muted" role="status" aria-busy="true">
          Loading payment history…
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

      {payments && payments.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No payments yet"
          description="Payments for your purchases and exchange requests, and payouts for your sales, will be listed here."
          action={
            <Link to="/market" className="btn btn--outline">
              Browse used parts
            </Link>
          }
        />
      ) : null}

      {payments && payments.length > 0 ? (
        <div className="mp-table-wrap">
          <table className="mp-table">
            <caption className="visually-hidden">Payment history for your account</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Type</th>
                <th scope="col">Method</th>
                <th scope="col">Status</th>
                <th scope="col" className="mp-table__num">
                  Amount
                </th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((entry) => {
                const isOrder = entry.subjectType === 'order';
                return (
                  <tr key={entry.id}>
                    <td>{formatDateOnly(entry.createdAt)}</td>
                    <td>{isOrder ? 'Order' : 'Exchange request'}</td>
                    <td>{paymentProviderLabel(entry.provider)}</td>
                    <td>
                      <span className={`mp-badge ${paymentLedgerStatusTone(entry.status)}`}>
                        {paymentLedgerStatusLabel(entry.status)}
                      </span>
                    </td>
                    <td className="mp-table__num">
                      {formatMoney(entry.amountPence)} {entry.currency}
                    </td>
                    <td>
                      {isOrder ? (
                        <Link to={`/account/purchases?order=${encodeURIComponent(entry.subjectId)}`}>
                          View order
                        </Link>
                      ) : (
                        <Link to={`/account/exchanges/${encodeURIComponent(entry.subjectId)}`}>
                          View exchange
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="mp-price-note">
        ReLoop records every card payment, recorded studio payment and seller payout in this
        append-only ledger. Amounts are in GBP.
      </p>
    </section>
  );
}

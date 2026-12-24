import { Link } from 'react-router-dom';
import { CircleAlert, History, RefreshCw } from 'lucide-react';
import type { TradeIn } from '../../types';
import { listExchangeRequests } from '../../lib/api-exchange';
import {
  tradeInStatusLabel,
  tradeInStatusTone,
} from '../../lib/exchange';
import { formatDateOnly } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';

function loadHistory(): Promise<TradeIn[]> {
  return listExchangeRequests().then((requests) =>
    requests.filter((request) => request.status === 'completed' || request.status === 'rejected'),
  );
}

export function AccountHistoryPage() {
  const resource = useResource<TradeIn[]>(
    'account-exchange-history',
    loadHistory,
    "We couldn't load your exchange history. Check your connection and try again.",
  );
  const requests = resource.data;

  return (
    <section className="dash__panel" aria-labelledby="account-history-title">
      <div className="dash__section-head">
        <h2 id="account-history-title">Completed and rejected requests</h2>
        <Link to="/account/exchanges" className="dash__link">
          All exchange requests
        </Link>
      </div>

      {resource.loading ? (
        <p className="muted" role="status" aria-busy="true">
          Loading exchange history…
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

      {requests && requests.length === 0 ? (
        <EmptyState
          icon={History}
          title="No exchange history yet"
          description="Completed and rejected trade-in requests will be listed here once an assessor has finished with them."
          action={
            <Link to="/account/exchanges" className="btn btn--outline">
              All exchange requests
            </Link>
          }
        />
      ) : null}

      {requests && requests.length > 0 ? (
        <div className="dash__list">
          {requests.map((request) => (
            <article className="dash__row" key={request.id}>
              <div className="dash__row-main">
                <strong>
                  <Link to={`/account/exchanges/${request.id}`}>{request.reference}</Link>
                </strong>
                <span>
                  Old part: {request.oldPart.brand} {request.oldPart.model} · Submitted{' '}
                  {formatDateOnly(request.createdAt)}
                </span>
                {request.valuation?.rejectionReason ? (
                  <span>Reason: {request.valuation.rejectionReason}</span>
                ) : request.valuation?.assessedValuePence !== null &&
                  request.valuation?.assessedValuePence !== undefined ? (
                  <span>Assessed value {formatMoney(request.valuation.assessedValuePence)}</span>
                ) : null}
              </div>
              <div className="dash__row-side">
                <span className={`mp-badge ${tradeInStatusTone(request.status)}`}>
                  {tradeInStatusLabel(request.status)}
                </span>
                <Link to={`/account/exchanges/${request.id}`} className="dash__link">
                  View request
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

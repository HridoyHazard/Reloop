import { Link } from 'react-router-dom';
import { CircleAlert, PackageSearch, RefreshCw } from 'lucide-react';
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

export function AccountExchangesPage() {
  const resource = useResource<TradeIn[]>(
    'account-exchanges',
    listExchangeRequests,
    "We couldn't load your exchange requests. Check your connection and try again.",
  );
  const requests = resource.data;

  return (
    <section className="dash__panel" aria-labelledby="account-exchanges-title">
      <div className="dash__section-head">
        <h2 id="account-exchanges-title">All exchange requests</h2>
        <Link to="/exchange/parts" className="btn btn--primary">
          Start an exchange
        </Link>
      </div>

      {resource.loading ? (
        <p className="muted" role="status" aria-busy="true">
          Loading exchange requests…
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
          icon={PackageSearch}
          title="No exchange requests yet"
          description="Trade in an old part against a tested ReLoop part. Upload real photos, get an indicative value and track the assessment here."
          action={
            <Link to="/exchange/parts" className="btn btn--primary">
              Browse exchange parts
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
                <span>
                  {request.status === 'approved' || request.status === 'completed'
                    ? `Balance ${formatMoney(request.pricing.payablePence)}`
                    : `Indicative value ${formatMoney(request.estimatePence)}`}
                </span>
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

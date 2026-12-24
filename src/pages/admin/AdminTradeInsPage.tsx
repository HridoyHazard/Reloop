import { Link, useSearchParams } from 'react-router-dom';
import { CircleAlert, PackageSearch, RefreshCw } from 'lucide-react';
import type { TradeIn, TradeInStatus } from '../../types';
import { listAdminTradeIns } from '../../lib/api-account';
import { formatDateOnly } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import {
  tradeInStatusLabel,
  tradeInStatusTone,
} from '../../lib/exchange';
import {
  paymentProviderLabel,
  paymentStatusLabel,
  paymentStatusTone,
} from '../../lib/orders';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';

const STATUS_OPTIONS: TradeInStatus[] = [
  'pending',
  'under_review',
  'approved',
  'rejected',
  'completed',
];

export function AdminTradeInsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status') ?? '';
  const status = STATUS_OPTIONS.includes(rawStatus as TradeInStatus) ? rawStatus : '';

  const resource = useResource<TradeIn[]>(
    `admin-trade-ins|${status}`,
    () => listAdminTradeIns(status || undefined),
    "We couldn't load exchange requests. Check your connection and try again.",
  );
  const requests = resource.data;

  function changeStatus(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('status', value);
    else next.delete('status');
    setSearchParams(next, { replace: true });
  }

  return (
    <section className="dash__panel" aria-labelledby="admin-trade-ins-title">
      <div className="dash__section-head">
        <h2 id="admin-trade-ins-title">Assessment queue</h2>
        <label className="filter-bar__group market-toolbar__sort">
          <span className="filter-bar__label">Filter by status</span>
          <select
            className="mp-select"
            aria-label="Filter trade-ins by status"
            value={status}
            onChange={(event) => changeStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {tradeInStatusLabel(option)}
              </option>
            ))}
          </select>
        </label>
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
          title={status ? 'No exchange requests with that status' : 'No exchange requests yet'}
          description={
            status
              ? 'Try another status filter to see the rest of the assessment queue.'
              : 'When students submit a trade-in it will appear here for assessment.'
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

      {requests && requests.length > 0 ? (
        <div className="mp-table-wrap">
          <table className="mp-table">
            <caption className="visually-hidden">Exchange requests awaiting assessment</caption>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Student</th>
                <th scope="col">Old part</th>
                <th scope="col">Value</th>
                <th scope="col">Status</th>
                <th scope="col">Payment</th>
                <th scope="col">Submitted</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => {
                const assessed = request.valuation?.assessedValuePence;
                const rejected = request.status === 'rejected';
                const paymentVisible =
                  request.status === 'approved' ||
                  request.status === 'completed' ||
                  request.payment?.status !== 'unpaid';
                return (
                  <tr key={request.id}>
                    <td>
                      <Link to={`/admin/trade-ins/${request.id}`}>{request.reference}</Link>
                      <div className="muted">{request.partSlug.replace(/-/g, ' ')}</div>
                    </td>
                    <td>
                      {request.student ? (
                        <>
                          <strong>{request.student.displayName}</strong>
                          <div className="muted">{request.student.email}</div>
                        </>
                      ) : (
                        'Student unavailable'
                      )}
                    </td>
                    <td>
                      {request.oldPart.brand} {request.oldPart.model}
                      <div className="muted">{request.oldPart.condition}</div>
                    </td>
                    <td>
                      {rejected ? (
                        '—'
                      ) : assessed !== null && assessed !== undefined ? (
                        <>
                          <strong>{formatMoney(assessed)}</strong>
                          <div className="muted">Assessed</div>
                        </>
                      ) : (
                        <>
                          {formatMoney(request.estimatePence)}
                          <div className="muted">Indicative</div>
                        </>
                      )}
                    </td>
                    <td>
                      <span className={`mp-badge ${tradeInStatusTone(request.status)}`}>
                        {tradeInStatusLabel(request.status)}
                      </span>
                    </td>
                    <td>
                      {paymentVisible ? (
                        <>
                          <span className={`mp-badge ${paymentStatusTone(request.payment.status)}`}>
                            {paymentStatusLabel(request.payment.status)}
                          </span>
                          <div className="muted">
                            {paymentProviderLabel(request.payment.provider)}
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{formatDateOnly(request.createdAt)}</td>
                    <td>
                      <div className="mp-table__actions">
                        <Link
                          to={`/admin/trade-ins/${request.id}`}
                          className="btn btn--outline btn--sm"
                        >
                          {request.status === 'pending'
                            ? 'Review'
                            : request.status === 'under_review'
                              ? 'Assess'
                              : 'View'}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

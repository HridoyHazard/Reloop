import { Link } from 'react-router-dom';
import { CircleAlert, RefreshCw } from 'lucide-react';
import type { AuditEntry, Listing, Order, Report, TradeIn } from '../../types';
import {
  listAdminAudit,
  listAdminListings,
  listAdminOrders,
  listAdminReports,
  listAdminTradeIns,
} from '../../lib/api-account';
import { formatDateOnly, formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { orderStatusLabel, orderStatusTone } from '../../lib/orders';
import {
  tradeInStatusLabel,
  tradeInStatusTone,
} from '../../lib/exchange';
import { useResource } from '../../lib/useResource';

interface AdminOverviewData {
  tradeIns: TradeIn[];
  listings: Listing[];
  reports: Report[];
  orders: Order[];
  audit: AuditEntry[];
}

function loadOverview(): Promise<AdminOverviewData> {
  return Promise.all([
    listAdminTradeIns(),
    listAdminListings(),
    listAdminReports('open'),
    listAdminOrders(),
    listAdminAudit(),
  ]).then(([tradeIns, listings, reports, orders, audit]) => ({
    tradeIns,
    listings,
    reports,
    orders,
    audit,
  }));
}

export function AdminOverviewPage() {
  const resource = useResource<AdminOverviewData>(
    'admin-overview',
    loadOverview,
    "We couldn't load the admin overview. Check your connection and try again.",
  );
  const data = resource.data;

  const waitingTradeIns = (data?.tradeIns ?? []).filter(
    (request) => request.status === 'pending' || request.status === 'under_review',
  );
  const awaitingPaymentOrders = (data?.orders ?? []).filter(
    (order) => order.status === 'pending_payment' && order.payment.status !== 'paid',
  );
  const activeListings = (data?.listings ?? []).filter(
    (listing) => listing.status === 'active',
  );

  return (
    <>
      {resource.loading ? (
        <section className="dash__panel" aria-busy="true">
          <p className="muted" role="status">
            Loading the admin overview…
          </p>
        </section>
      ) : null}

      {resource.error ? (
        <section className="dash__panel">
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
        </section>
      ) : null}

      {data ? (
        <>
          <div className="dash__stats">
            <article className="dash__stat">
              <span className="dash__stat-label">Trade-ins to review</span>
              <span className="dash__stat-value">{waitingTradeIns.length}</span>
              <span className="dash__stat-note">Pending or under review</span>
              <Link to="/admin/trade-ins" className="dash__link">
                Open queue
              </Link>
            </article>
            <article className="dash__stat">
              <span className="dash__stat-label">Open reports</span>
              <span className="dash__stat-value">{data.reports.length}</span>
              <span className="dash__stat-note">Awaiting a moderation decision</span>
              <Link to="/admin/reports" className="dash__link">
                Review reports
              </Link>
            </article>
            <article className="dash__stat">
              <span className="dash__stat-label">Active listings</span>
              <span className="dash__stat-value">{activeListings.length}</span>
              <span className="dash__stat-note">Live on the used-parts marketplace</span>
              <Link to="/admin/listings" className="dash__link">
                Moderate listings
              </Link>
            </article>
            <article className="dash__stat">
              <span className="dash__stat-label">Orders awaiting payment</span>
              <span className="dash__stat-value">{awaitingPaymentOrders.length}</span>
              <span className="dash__stat-note">Reserved while payment is recorded</span>
              <Link to="/admin/orders" className="dash__link">
                Monitor orders
              </Link>
            </article>
          </div>

          <section className="dash__panel" aria-labelledby="admin-overview-tradeins">
            <div className="dash__section-head">
              <h2 id="admin-overview-tradeins">Trade-ins awaiting review</h2>
              <Link to="/admin/trade-ins" className="dash__link">
                Full queue
              </Link>
            </div>
            {waitingTradeIns.length === 0 ? (
              <p className="muted">No trade-ins are waiting for review.</p>
            ) : (
              <div className="dash__list">
                {waitingTradeIns.slice(0, 5).map((request) => (
                  <article className="dash__row" key={request.id}>
                    <div className="dash__row-main">
                      <strong>
                        <Link to={`/admin/trade-ins/${request.id}`}>{request.reference}</Link>
                      </strong>
                      <span>
                        {request.student
                          ? `${request.student.displayName} (${request.student.email})`
                          : 'Student details unavailable'}
                      </span>
                      <span>
                        Old part: {request.oldPart.brand} {request.oldPart.model} · Indicative{' '}
                        {formatMoney(request.estimatePence)}
                      </span>
                    </div>
                    <div className="dash__row-side">
                      <span className={`mp-badge ${tradeInStatusTone(request.status)}`}>
                        {tradeInStatusLabel(request.status)}
                      </span>
                      <Link to={`/admin/trade-ins/${request.id}`} className="dash__link">
                        Assess request
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash__panel" aria-labelledby="admin-overview-orders">
            <div className="dash__section-head">
              <h2 id="admin-overview-orders">Orders awaiting payment</h2>
              <Link to="/admin/orders" className="dash__link">
                All orders
              </Link>
            </div>
            {awaitingPaymentOrders.length === 0 ? (
              <p className="muted">No orders are waiting for payment.</p>
            ) : (
              <div className="dash__list">
                {awaitingPaymentOrders.slice(0, 5).map((order) => (
                  <article className="dash__row" key={order.id}>
                    <div className="dash__row-main">
                      <strong>{order.reference}</strong>
                      <span>
                        {order.item.title} · Buyer{' '}
                        {order.buyer ? order.buyer.displayName : 'unknown'} ·{' '}
                        {formatMoney(order.amount.totalPence)}
                      </span>
                    </div>
                    <div className="dash__row-side">
                      <span className={`mp-badge ${orderStatusTone(order.status)}`}>
                        {orderStatusLabel(order.status)}
                      </span>
                      <Link to="/admin/orders" className="dash__link">
                        Record payment
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash__panel" aria-labelledby="admin-overview-audit">
            <div className="dash__section-head">
              <h2 id="admin-overview-audit">Recent admin activity</h2>
            </div>
            {data.audit.length === 0 ? (
              <p className="muted">No admin actions have been recorded yet.</p>
            ) : (
              <div className="dash__list">
                {data.audit.slice(0, 10).map((entry) => (
                  <article className="dash__row dash__row--cream" key={entry.id}>
                    <div className="dash__row-main">
                      <strong>{entry.summary}</strong>
                      <span>
                        {entry.action} · {entry.targetType} · {formatDateTime(entry.at)}
                      </span>
                    </div>
                    <div className="dash__row-side">
                      <span className="muted">{formatDateOnly(entry.at)}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}

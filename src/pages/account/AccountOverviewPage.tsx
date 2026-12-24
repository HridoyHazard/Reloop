import { Link, useOutletContext } from 'react-router-dom';
import { CircleAlert, RefreshCw } from 'lucide-react';
import type { Listing, NotificationItem, Order, TradeIn } from '../../types';
import { listExchangeRequests } from '../../lib/api-exchange';
import { listOrders } from '../../lib/api-orders';
import { listMyListings } from '../../lib/api-market';
import { listNotifications } from '../../lib/api-account';
import type { AccountLayoutContext } from '../../lib/dashboard';
import { formatDateOnly } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { orderStatusLabel, orderStatusTone } from '../../lib/orders';
import {
  tradeInStatusLabel,
  tradeInStatusTone,
} from '../../lib/exchange';
import { listingStatusLabel, listingStatusTone } from '../../lib/market';
import { useResource } from '../../lib/useResource';
import { usePageTitle } from '../../lib/usePageTitle';

interface OverviewActivity {
  exchanges: TradeIn[];
  purchases: Order[];
  listings: Listing[];
  notifications: NotificationItem[];
}

function loadActivity(): Promise<OverviewActivity> {
  return Promise.all([
    listExchangeRequests(),
    listOrders('buyer'),
    listMyListings(),
    listNotifications(),
  ]).then(([exchanges, purchases, listings, notifications]) => ({
    exchanges,
    purchases,
    listings,
    notifications,
  }));
}

function SummaryStats({ context }: { context: AccountLayoutContext }) {
  const { summary, loading } = context;

  if (!summary) {
    return loading ? (
      <p className="muted" role="status" aria-busy="true">
        Loading account summary…
      </p>
    ) : null;
  }

  const cards: Array<{
    label: string;
    value: number;
    note: string;
    to: string;
    linkLabel: string;
  }> = [
    {
      label: 'Exchange requests',
      value: summary.exchanges,
      note: 'Trade-ins you have submitted',
      to: '/account/exchanges',
      linkLabel: 'View exchanges',
    },
    {
      label: 'Active listings',
      value: summary.activeListings,
      note: 'Live on the used parts marketplace',
      to: '/account/listings',
      linkLabel: 'View listings',
    },
    {
      label: 'Purchases',
      value: summary.purchases,
      note: 'Orders you have placed',
      to: '/account/purchases',
      linkLabel: 'View purchases',
    },
    {
      label: 'Sales',
      value: summary.sales,
      note: 'Orders for your listings',
      to: '/account/sales',
      linkLabel: 'View sales',
    },
    {
      label: 'Unread alerts',
      value: summary.unreadNotifications,
      note: 'Notifications waiting for you',
      to: '/account/notifications',
      linkLabel: 'View notifications',
    },
    {
      label: 'Payment records',
      value: summary.payments,
      note: 'Payments and payouts on your account',
      to: '/account/payments',
      linkLabel: 'View payments',
    },
  ];

  return (
    <div className="dash__stats">
      {cards.map((card) => (
        <article className="dash__stat" key={card.label}>
          <span className="dash__stat-label">{card.label}</span>
          <span className="dash__stat-value">{card.value}</span>
          <span className="dash__stat-note">{card.note}</span>
          <Link to={card.to} className="dash__link">
            {card.linkLabel}
          </Link>
        </article>
      ))}
    </div>
  );
}

export function AccountOverviewPage() {
  usePageTitle('Your account — ReLoop Tech');
  const context = useOutletContext<AccountLayoutContext>();
  const resource = useResource<OverviewActivity>(
    'overview',
    loadActivity,
    "We couldn't load your recent activity. Check your connection and try again.",
  );
  const activity = resource.data;

  return (
    <>
      <SummaryStats context={context} />

      <section className="dash__panel" aria-labelledby="overview-quick-actions">
        <div className="dash__section-head">
          <h2 id="overview-quick-actions">Quick actions</h2>
        </div>
        <div className="mp-actions">
          <Link to="/exchange/new" className="btn btn--primary">
            Start an exchange
          </Link>
          <Link to="/market/new" className="btn btn--outline">
            List a used part
          </Link>
          <Link to="/market" className="btn btn--outline">
            Browse used parts
          </Link>
          <Link to="/exchange/parts" className="btn btn--outline">
            Browse exchange parts
          </Link>
        </div>
      </section>

      <section className="dash__panel" aria-labelledby="overview-recent-title">
        <div className="dash__section-head">
          <h2 id="overview-recent-title">Recent activity</h2>
          {resource.error ? null : (
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={resource.retry}
              disabled={resource.loading}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Refresh
            </button>
          )}
        </div>

        {resource.loading ? (
          <p className="muted" role="status" aria-busy="true">
            Loading your recent activity…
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

        {activity ? (
          <div className="mp-stack">
            <div>
              <h3>Latest exchange requests</h3>
              {activity.exchanges.length === 0 ? (
                <p className="muted">
                  No exchange requests yet.{' '}
                  <Link to="/exchange/parts">Browse exchange parts</Link> to trade in an old part.
                </p>
              ) : (
                <div className="dash__list">
                  {activity.exchanges.slice(0, 3).map((request) => (
                    <article className="dash__row" key={request.id}>
                      <div className="dash__row-main">
                        <strong>
                          <Link to={`/account/exchanges/${request.id}`}>{request.reference}</Link>
                        </strong>
                        <span>
                          Old part: {request.oldPart.brand} {request.oldPart.model} · Submitted{' '}
                          {formatDateOnly(request.createdAt)}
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
              )}
            </div>

            <div>
              <h3>Latest purchases</h3>
              {activity.purchases.length === 0 ? (
                <p className="muted">
                  No purchases yet.{' '}
                  <Link to="/market">Browse used parts</Link> to find a part.
                </p>
              ) : (
                <div className="dash__list">
                  {activity.purchases.slice(0, 3).map((order) => (
                    <article className="dash__row" key={order.id}>
                      <div className="dash__row-main">
                        <strong>{order.item.title}</strong>
                        <span>
                          Order {order.reference} · {formatMoney(order.amount.totalPence)} ·{' '}
                          {formatDateOnly(order.createdAt)}
                        </span>
                      </div>
                      <div className="dash__row-side">
                        <span className={`mp-badge ${orderStatusTone(order.status)}`}>
                          {orderStatusLabel(order.status)}
                        </span>
                        <Link
                          to={`/account/purchases?order=${encodeURIComponent(order.id)}`}
                          className="dash__link"
                        >
                          View order
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3>Latest listings</h3>
              {activity.listings.length === 0 ? (
                <p className="muted">
                  No listings yet.{' '}
                  <Link to="/market/new">List a used part</Link> with your own photos and price.
                </p>
              ) : (
                <div className="dash__list">
                  {activity.listings.slice(0, 3).map((listing) => (
                    <article className="dash__row" key={listing.id}>
                      <div className="dash__row-main">
                        <strong>{listing.title}</strong>
                        <span>
                          {listing.brand} {listing.model} · {formatMoney(listing.pricePence)}
                        </span>
                      </div>
                      <div className="dash__row-side">
                        <span className={`mp-badge ${listingStatusTone(listing.status)}`}>
                          {listingStatusLabel(listing.status)}
                        </span>
                        <Link to="/account/listings" className="dash__link">
                          Manage listing
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>

      <section className="dash__panel" aria-labelledby="overview-notifications-title">
        <div className="dash__section-head">
          <h2 id="overview-notifications-title">Latest notifications</h2>
          <Link to="/account/notifications" className="dash__link">
            All notifications
          </Link>
        </div>
        {activity && activity.notifications.length === 0 ? (
          <p className="muted">No notifications yet. We will let you know when something changes.</p>
        ) : null}
        {activity && activity.notifications.length > 0 ? (
          <div className="dash__list">
            {activity.notifications.slice(0, 3).map((notification) => (
              <article
                className={`dash__row${notification.readAt ? '' : ' dash__row--cream'}`}
                key={notification.id}
              >
                <div className="dash__row-main">
                  <strong>{notification.title}</strong>
                  <span>{notification.body}</span>
                  <span>{formatDateOnly(notification.createdAt)}</span>
                </div>
                <div className="dash__row-side">
                  {notification.link ? (
                    <Link to={notification.link} className="dash__link">
                      Open
                    </Link>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>
    </>
  );
}

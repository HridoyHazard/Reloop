import { Link, useOutletContext } from 'react-router-dom';
import { CircleAlert, RefreshCw, Tag } from 'lucide-react';
import type { Order } from '../../types';
import { listOrders } from '../../lib/api-orders';
import type { AccountLayoutContext } from '../../lib/dashboard';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';
import { OrderCard } from './OrderCard';

export function AccountSalesPage() {
  const context = useOutletContext<AccountLayoutContext | undefined>();
  const resource = useResource<Order[]>(
    'account-sales',
    () => listOrders('seller'),
    "We couldn't load your sales. Check your connection and try again.",
  );
  const orders = resource.data;

  function handleUpdated(updated: Order) {
    resource.setData((previous) =>
      previous ? previous.map((order) => (order.id === updated.id ? updated : order)) : previous,
    );
    context?.refresh();
  }

  return (
    <section className="dash__panel" aria-labelledby="account-sales-title">
      <div className="dash__section-head">
        <h2 id="account-sales-title">Your sales</h2>
        <Link to="/market/new" className="btn btn--outline">
          List a part
        </Link>
      </div>

      <p className="mp-price-note">
        ReLoop holds the buyer&rsquo;s payment until they confirm receipt. Your payout is released
        after that and recorded in your payment history.
      </p>

      {resource.loading ? (
        <p className="muted" role="status" aria-busy="true">
          Loading your sales…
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
          icon={Tag}
          title="No sales yet"
          description="When someone buys one of your listings, the order, payment and payout state will appear here."
          action={
            <Link to="/market/new" className="btn btn--primary">
              List a part
            </Link>
          }
        />
      ) : null}

      {orders && orders.length > 0 ? (
        <div className="mp-stack">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              role="seller"
              onUpdated={handleUpdated}
              onReload={resource.retry}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

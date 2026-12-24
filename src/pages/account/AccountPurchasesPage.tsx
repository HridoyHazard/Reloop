import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, Clock, PackageSearch, RefreshCw } from 'lucide-react';
import type { Order } from '../../types';
import { listOrders } from '../../lib/api-orders';
import type { AccountLayoutContext } from '../../lib/dashboard';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';
import { OrderCard } from './OrderCard';

export function AccountPurchasesPage() {
  const context = useOutletContext<AccountLayoutContext | undefined>();
  const [searchParams] = useSearchParams();
  const returnedOrderId = searchParams.get('order');

  const resource = useResource<Order[]>(
    'account-purchases',
    () => listOrders('buyer'),
    "We couldn't load your purchases. Check your connection and try again.",
  );
  const orders = resource.data;
  const returnedOrder = returnedOrderId
    ? (orders ?? []).find((order) => order.id === returnedOrderId) ?? null
    : null;

  function handleUpdated(updated: Order) {
    resource.setData((previous) =>
      previous ? previous.map((order) => (order.id === updated.id ? updated : order)) : previous,
    );
    context?.refresh();
  }

  return (
    <section className="dash__panel" aria-labelledby="account-purchases-title">
      <div className="dash__section-head">
        <h2 id="account-purchases-title">Your purchases</h2>
        <Link to="/market" className="btn btn--outline">
          Browse used parts
        </Link>
      </div>

      <div className="mp-stack">
        {returnedOrderId && orders ? (
          returnedOrder ? (
            returnedOrder.payment.status === 'paid' ? (
              <div className="mp-notice mp-notice--success" role="status">
                <CheckCircle2 size={19} aria-hidden="true" />
                <div className="mp-stack mp-stack--tight">
                  <p>
                    Payment received for order <strong>{returnedOrder.reference}</strong>.
                  </p>
                  <p>The seller will arrange handover, and you can confirm receipt below once you have the part.</p>
                </div>
              </div>
            ) : (
              <div className="mp-notice mp-notice--info" role="status">
                <Clock size={19} aria-hidden="true" />
                <div className="mp-stack mp-stack--tight">
                  <p>
                    We are confirming payment for order <strong>{returnedOrder.reference}</strong>{' '}
                    with the provider. Refresh in a moment if its status has not updated.
                  </p>
                  <p>
                    <button
                      type="button"
                      className="inline-alert__action"
                      onClick={resource.retry}
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                      Refresh orders
                    </button>
                  </p>
                </div>
              </div>
            )
          ) : (
            <div className="mp-notice mp-notice--info" role="status">
              <CircleAlert size={19} aria-hidden="true" />
              <span>We couldn&rsquo;t find that order on this account.</span>
            </div>
          )
        ) : null}

        {resource.loading ? (
          <p className="muted" role="status" aria-busy="true">
            Loading your purchases…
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
            title="No purchases yet"
            description="Buy a used part from the marketplace and its order, payment and receipt confirmation will appear here."
            action={
              <Link to="/market" className="btn btn--primary">
                Browse used parts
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
                role="buyer"
                onUpdated={handleUpdated}
                onReload={resource.retry}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

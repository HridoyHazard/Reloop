import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { CheckCircle2, CircleAlert, ImageOff, RefreshCw } from 'lucide-react';
import type { Listing } from '../../types';
import {
  isListingLocked,
  listingLockedMessage,
  listingStatusLabel,
  listingStatusTone,
} from '../../lib/market';
import { listMyListings, removeListing } from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import type { AccountLayoutContext } from '../../lib/dashboard';
import { formatMoney } from '../../lib/money';
import { conditionLabel } from '../../components/parts/ConditionBadge';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';

export function AccountListingsPage() {
  const context = useOutletContext<AccountLayoutContext | undefined>();
  const resource = useResource<Listing[]>(
    'account-listings',
    listMyListings,
    "We couldn't load your listings. Check your connection and try again.",
  );
  const listings = resource.data;

  const [removeTarget, setRemoveTarget] = useState<Listing | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function handleRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoving(true);
    setRemoveError(null);
    removeListing(target.id)
      .then(() => {
        resource.setData((previous) =>
          previous
            ? previous.map((listing) =>
                listing.id === target.id
                  ? {
                      ...listing,
                      status: 'removed' as const,
                      moderation: {
                        ...listing.moderation,
                        state: 'removed' as const,
                        reason: 'Removed by seller',
                        at: new Date().toISOString(),
                      },
                    }
                  : listing,
              )
            : previous,
        );
        setNotice(`Listing "${target.title}" was removed from the marketplace.`);
        setRemoveTarget(null);
        context?.refresh();
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 409 || error.status === 404) {
            setRemoveTarget(null);
            setActionError(error.message);
            resource.retry();
            context?.refresh();
            return;
          }
          setRemoveError(error.message);
          return;
        }
        setRemoveError('We could not remove this listing. Check your connection and try again.');
      })
      .finally(() => {
        setRemoving(false);
      });
  }

  return (
    <>
      <section className="dash__panel" aria-labelledby="account-listings-title">
        <div className="dash__section-head">
          <h2 id="account-listings-title">Your listings</h2>
          <Link to="/market/new" className="btn btn--primary">
            List a part
          </Link>
        </div>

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
              Loading your listings…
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

          {listings && listings.length === 0 ? (
            <EmptyState
              icon={ImageOff}
              title="No listings yet"
              description="Sell an old or unused part with your own real photos, your price and honest condition notes. Listing photos are public."
              action={
                <Link to="/market/new" className="btn btn--primary">
                  List a part
                </Link>
              }
            />
          ) : null}

          {listings && listings.length > 0 ? (
            <div className="dash__list">
              {listings.map((listing) => {
                const locked = isListingLocked(listing.status);
                const visible = listing.status !== 'removed' && listing.status !== 'draft';
                return (
                  <article className="dash__row" key={listing.id}>
                    <div className="dash__row-main">
                      <strong>
                        {visible ? (
                          <Link to={`/market/${encodeURIComponent(listing.id)}`}>
                            {listing.title}
                          </Link>
                        ) : (
                          listing.title
                        )}
                      </strong>
                      <span>
                        {listing.brand} {listing.model} · {conditionLabel(listing.condition)} ·{' '}
                        {formatMoney(listing.pricePence)} · {listing.views} view
                        {listing.views === 1 ? '' : 's'}
                      </span>
                      {listing.status === 'removed' ? (
                        <span>
                          {listing.moderation?.reason
                            ? `Removed: ${listing.moderation.reason}`
                            : 'Removed from the marketplace.'}
                        </span>
                      ) : listing.status === 'reserved' ? (
                        <span>
                          Reserved while a buyer pays. {listingLockedMessage('reserved', 'edited')}
                        </span>
                      ) : listing.status === 'sold' ? (
                        <span>Sold. {listingLockedMessage('sold', 'edited')}</span>
                      ) : null}
                    </div>
                    <div className="dash__row-side">
                      <span className={`mp-badge ${listingStatusTone(listing.status)}`}>
                        {listingStatusLabel(listing.status)}
                      </span>
                      <div className="dash__row-actions">
                        {visible ? (
                          <Link
                            to={`/market/${encodeURIComponent(listing.id)}`}
                            className="btn btn--outline btn--sm"
                          >
                            View listing
                          </Link>
                        ) : null}
                        {!locked ? (
                          <>
                            <Link
                              to={`/market/${encodeURIComponent(listing.id)}/edit`}
                              className="btn btn--outline btn--sm"
                            >
                              Edit
                            </Link>
                            <button
                              type="button"
                              className="btn btn--outline btn--sm"
                              onClick={() => {
                                setRemoveError(null);
                                setNotice(null);
                                setActionError(null);
                                setRemoveTarget(listing);
                              }}
                            >
                              Remove
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}

          <p className="mp-price-note">
            Sold and reserved listings are locked while the order completes. Removing a listing
            takes it off the marketplace immediately.
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={`Remove "${removeTarget?.title ?? ''}"?`}
        description="It will disappear from browse and its public page will return 404. Buyers will no longer be able to find it."
        confirmLabel="Remove listing"
        cancelLabel="Keep listing"
        tone="danger"
        busy={removing}
        onConfirm={handleRemove}
        onCancel={() => {
          if (!removing) {
            setRemoveTarget(null);
            setRemoveError(null);
          }
        }}
      >
        {removeError ? (
          <p className="field__error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{removeError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

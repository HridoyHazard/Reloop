import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CircleAlert, ImageOff, RefreshCw } from 'lucide-react';
import type { Listing } from '../../types';
import { listMyListings } from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import { isListingLocked, listingLockedMessage } from '../../lib/market';
import { usePageTitle } from '../../lib/usePageTitle';
import { EmptyState } from '../../components/parts/EmptyState';
import { ListingForm } from './ListingForm';

interface EditState {
  key: string;
  listing: Listing | null;
  notFound: boolean;
  error: boolean;
}

export function ListingEditPage() {
  usePageTitle('Edit listing — ReLoop Tech');
  const { id = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<EditState | null>(null);
  const key = `${id}|${attempt}`;

  useEffect(() => {
    let active = true;
    const currentKey = `${id}|${attempt}`;
    listMyListings()
      .then((listings) => {
        if (!active) return;
        const found = id ? listings.find((listing) => listing.id === id) ?? null : null;
        setState({ key: currentKey, listing: found, notFound: !found, error: false });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const notFound = error instanceof ApiError && error.status === 404;
        setState({ key: currentKey, listing: null, notFound, error: !notFound });
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const current = state?.key === key ? state : null;

  if (!current) {
    return (
      <div className="container section section--tight" role="status" aria-live="polite" aria-busy="true">
        <p className="muted">Loading your listing…</p>
      </div>
    );
  }

  if (current.notFound) {
    return (
      <section className="section section--paper">
        <div className="container">
          <EmptyState
            icon={ImageOff}
            title="We couldn't find that listing"
            description="It may belong to another account, or the link may be wrong. You can only edit listings published from your own account."
            action={
              <Link to="/account/listings" className="btn btn--primary">
                My listings
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  if (current.error || !current.listing) {
    return (
      <section className="section section--paper">
        <div className="container mp-stack">
          <div className="inline-alert inline-alert--error" role="alert">
            <CircleAlert size={20} aria-hidden="true" />
            <div>
              <p>We could not load this listing. Check your connection and try again.</p>
              <button
                type="button"
                className="inline-alert__action"
                onClick={() => setAttempt((value) => value + 1)}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
          <p>
            <Link to="/account/listings" className="btn btn--outline">
              Back to my listings
            </Link>
          </p>
        </div>
      </section>
    );
  }

  const listing = current.listing;

  if (isListingLocked(listing.status)) {
    const reason = listing.moderation?.reason;
    return (
      <section className="section section--paper">
        <div className="container mp-stack">
          <nav className="mp-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/account">Account</Link>
            <span aria-hidden="true">/</span>
            <Link to="/account/listings">My listings</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Edit listing</span>
          </nav>
          <div>
            <p className="eyebrow">Used parts marketplace</p>
            <h1>This listing can&rsquo;t be edited.</h1>
          </div>
          <div className="mp-notice mp-notice--warning" role="status">
            <CircleAlert size={19} aria-hidden="true" />
            <div className="mp-stack mp-stack--tight">
              <p>
                <strong>{listingLockedMessage(listing.status, 'edited')}</strong>
              </p>
              {listing.status === 'reserved' ? (
                <p>
                  A buyer is currently paying for &ldquo;{listing.title}&rdquo;. If their payment
                  does not complete, the listing returns to active automatically.
                </p>
              ) : null}
              {listing.status === 'sold' ? (
                <p>
                  &ldquo;{listing.title}&rdquo; has been sold. The sale stays on record for both
                  the buyer and you.
                </p>
              ) : null}
              {listing.status === 'removed' ? (
                <p>
                  &ldquo;{listing.title}&rdquo; was removed from the marketplace.
                  {reason ? ` Reason: ${reason}` : ''}
                </p>
              ) : null}
            </div>
          </div>
          <div className="mp-actions">
            <Link to="/account/listings" className="btn btn--primary">
              My listings
            </Link>
            <Link to="/market" className="btn btn--outline">
              Browse used parts
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return <ListingForm mode="edit" listing={listing} />;
}

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, ImageOff, RefreshCw } from 'lucide-react';
import { listingRemovalSchema } from '../../../shared/parts-validation.js';
import type { Listing, ListingStatus } from '../../types';
import {
  listAdminListings,
  removeAdminListing,
  restoreAdminListing,
} from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import {
  listingStatusLabel,
  listingStatusTone,
} from '../../lib/market';
import { formatDateOnly } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useResource } from '../../lib/useResource';
import { ConditionBadge } from '../../components/parts/ConditionBadge';
import { TextAreaField } from '../../components/Field';
import { EmptyState } from '../../components/parts/EmptyState';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';

const STATUS_OPTIONS: ListingStatus[] = ['active', 'reserved', 'sold', 'removed', 'draft'];

interface DialogState {
  type: 'remove' | 'restore';
  listing: Listing;
}

export function AdminListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status') ?? '';
  const status = STATUS_OPTIONS.includes(rawStatus as ListingStatus) ? rawStatus : '';

  const resource = useResource<Listing[]>(
    `admin-listings|${status}`,
    () => listAdminListings(status || undefined),
    "We couldn't load listings. Check your connection and try again.",
  );
  const listings = resource.data;

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function changeStatus(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('status', value);
    else next.delete('status');
    setSearchParams(next, { replace: true });
  }

  function openDialog(next: DialogState) {
    setDialog(next);
    setReason('');
    setDialogError(null);
    setNotice(null);
    setActionError(null);
  }

  function closeDialog() {
    if (busy) return;
    setDialog(null);
    setReason('');
    setDialogError(null);
  }

  function handleConfirm() {
    if (!dialog) return;
    const target = dialog.listing;
    if (dialog.type === 'remove') {
      const parsed = listingRemovalSchema.safeParse({ reason });
      if (!parsed.success) {
        setDialogError(
          parsed.error.issues[0]?.message ?? 'Give a short reason the seller can act on',
        );
        return;
      }
      const cleanReason = parsed.data.reason;
      setBusy(true);
      setDialogError(null);
      removeAdminListing(target.id, cleanReason)
        .then(() => {
          resource.setData((previous) =>
            previous
              ? previous.map((listing) =>
                  listing.id === target.id
                    ? {
                        ...listing,
                        status: 'removed' as const,
                        moderation: {
                          state: 'removed' as const,
                          reason: cleanReason,
                          by: null,
                          at: new Date().toISOString(),
                        },
                      }
                    : listing,
                )
              : previous,
          );
          setDialog(null);
          setNotice(`Listing "${target.title}" was removed. The seller was notified with your reason.`);
        })
        .catch((error: unknown) => {
          if (error instanceof ApiError) {
            if (error.status === 409 || error.status === 404) {
              setDialog(null);
              setActionError(error.message);
              resource.retry();
              return;
            }
            setDialogError(error.message);
            return;
          }
          setDialogError('We could not remove this listing. Check your connection and try again.');
        })
        .finally(() => {
          setBusy(false);
        });
      return;
    }

    setBusy(true);
    setDialogError(null);
    restoreAdminListing(target.id)
      .then(() => {
        resource.setData((previous) =>
          previous
            ? previous.map((listing) =>
                listing.id === target.id
                  ? {
                      ...listing,
                      status: 'active' as const,
                      moderation: {
                        state: 'none' as const,
                        reason: null,
                        by: null,
                        at: null,
                      },
                    }
                  : listing,
              )
            : previous,
        );
        setDialog(null);
        setNotice(`Listing "${target.title}" is live on the marketplace again.`);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 409 || error.status === 404) {
            setDialog(null);
            setActionError(error.message);
            resource.retry();
            return;
          }
          setDialogError(error.message);
          return;
        }
        setDialogError('We could not restore this listing. Check your connection and try again.');
      })
      .finally(() => {
        setBusy(false);
      });
  }

  const removing = dialog?.type === 'remove';

  return (
    <>
      <section className="dash__panel" aria-labelledby="admin-listings-title">
        <div className="dash__section-head">
          <h2 id="admin-listings-title">All listings</h2>
          <label className="filter-bar__group market-toolbar__sort">
            <span className="filter-bar__label">Filter by status</span>
            <select
              className="mp-select"
              aria-label="Filter listings by status"
              value={status}
              onChange={(event) => changeStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {listingStatusLabel(option)}
                </option>
              ))}
            </select>
          </label>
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
              Loading listings…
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
              title={status ? 'No listings with that status' : 'No listings yet'}
              description={
                status
                  ? 'Try another status filter to see the rest of the marketplace listings.'
                  : 'When students list used parts they will appear here for moderation.'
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

          {listings && listings.length > 0 ? (
            <div className="mp-table-wrap">
              <table className="mp-table">
                <caption className="visually-hidden">Marketplace listings for moderation</caption>
                <thead>
                  <tr>
                    <th scope="col">Listing</th>
                    <th scope="col">Price</th>
                    <th scope="col">Condition</th>
                    <th scope="col">Status</th>
                    <th scope="col">Details</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((listing) => {
                    const visible =
                      listing.status === 'active' ||
                      listing.status === 'reserved' ||
                      listing.status === 'sold';
                    const canRemove =
                      listing.status !== 'removed' &&
                      listing.status !== 'reserved' &&
                      listing.status !== 'sold';
                    return (
                      <tr key={listing.id}>
                        <td>
                          <strong>{listing.title}</strong>
                          <div className="muted">
                            {listing.brand} {listing.model}
                            {listing.seller ? ` · ${listing.seller.displayName}` : ''}
                          </div>
                        </td>
                        <td>{formatMoney(listing.pricePence)}</td>
                        <td>
                          <ConditionBadge condition={listing.condition} />
                        </td>
                        <td>
                          <span className={`mp-badge ${listingStatusTone(listing.status)}`}>
                            {listingStatusLabel(listing.status)}
                          </span>
                        </td>
                        <td>
                          <div className="muted">
                            {listing.views} view{listing.views === 1 ? '' : 's'} · Listed{' '}
                            {formatDateOnly(listing.publishedAt ?? listing.createdAt)}
                          </div>
                          {listing.status === 'removed' && listing.moderation?.reason ? (
                            <div>Reason: {listing.moderation.reason}</div>
                          ) : null}
                        </td>
                        <td>
                          <div className="mp-table__actions">
                            {visible ? (
                              <Link
                                to={`/market/${encodeURIComponent(listing.id)}`}
                                className="btn btn--outline btn--sm"
                              >
                                View
                              </Link>
                            ) : null}
                            {canRemove ? (
                              <button
                                type="button"
                                className="btn btn--outline btn--sm"
                                onClick={() => openDialog({ type: 'remove', listing })}
                              >
                                Remove
                              </button>
                            ) : null}
                            {listing.status === 'removed' ? (
                              <button
                                type="button"
                                className="btn btn--outline btn--sm"
                                onClick={() => openDialog({ type: 'restore', listing })}
                              >
                                Restore
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>

      <ConfirmDialog
        open={dialog !== null}
        title={
          dialog
            ? dialog.type === 'remove'
              ? `Remove "${dialog.listing.title}"?`
              : `Restore "${dialog.listing.title}"?`
            : 'Listing moderation'
        }
        description={
          dialog?.type === 'remove'
            ? 'This takes the listing off the marketplace immediately. Its public page will return 404 and the seller sees your reason.'
            : 'This puts the listing back on the marketplace if it still has at least one photo. Matching saved searches will be notified.'
        }
        confirmLabel={removing ? 'Remove listing' : 'Restore listing'}
        cancelLabel="Cancel"
        tone={removing ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={handleConfirm}
        onCancel={closeDialog}
      >
        {removing ? (
          <TextAreaField
            id="field-removalReason"
            label="Reason shown to the seller"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setDialogError(null);
            }}
            error={dialogError ?? undefined}
            hint="At least 5 characters. The seller sees this in their notifications and on the listing."
            rows={3}
            maxLength={500}
            required
          />
        ) : dialogError ? (
          <p className="field__error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{dialogError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

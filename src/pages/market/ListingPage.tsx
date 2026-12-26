import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CircleAlert,
  Clock,
  CreditCard,
  Flag,
  ImageOff,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  MARKETPLACE_POSTAGE_PENCE,
  calculateOrderTotal,
} from '../../../shared/marketplace-pricing.js';
import { orderCreateSchema, reportSchema } from '../../../shared/parts-validation.js';
import type { FieldError, FulfilmentMethod, Listing, Order } from '../../types';
import { getListing, reportListing } from '../../lib/api-market';
import { createOrder } from '../../lib/api-orders';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  partCategoryLabel,
  partConditionLabel,
  fulfilmentLabel,
} from '../../lib/exchange';
import {
  REPORT_REASON_OPTIONS,
  listingStatusLabel,
  listingStatusTone,
} from '../../lib/market';
import { formatMoney } from '../../lib/money';
import { formatDateOnly, formatMonthYear } from '../../lib/dates';
import { imageUrl } from '../../lib/images';
import { usePageTitle } from '../../lib/usePageTitle';
import { SelectField, TextAreaField, TextField } from '../../components/Field';
import { ErrorSummary } from '../../components/ErrorSummary';
import { ConditionBadge } from '../../components/parts/ConditionBadge';
import { PhotoGallery } from '../../components/parts/PhotoGallery';
import { EmptyState } from '../../components/parts/EmptyState';

interface LocationState {
  notice?: string;
}

interface DetailState {
  key: string;
  listing: Listing | null;
  notFound: boolean;
  error: boolean;
}

function buyFieldTarget(field: string): string {
  if (field === 'addressLine') return 'field-addressLine';
  if (field === 'postcode') return 'field-postcode';
  if (field === 'fulfilment') return 'field-fulfilment';
  return 'buy-error-summary';
}

function toBuyFieldErrors(
  items: Array<{ field?: string; path?: Array<string | number>; message: string }>,
): FieldError[] {
  return items.map((item) => {
    const field = item.field ?? item.path?.join('.') ?? 'form';
    return {
      field: field || 'form',
      message: item.message,
      targetId: buyFieldTarget(field || 'form'),
    };
  });
}

function reportFieldTarget(field: string): string {
  if (field === 'reason') return 'field-report-reason';
  if (field === 'details') return 'field-report-details';
  return 'report-error-summary';
}

function toReportFieldErrors(
  items: Array<{ field?: string; path?: Array<string | number>; message: string }>,
): FieldError[] {
  return items.map((item) => {
    const field = item.field ?? item.path?.join('.') ?? 'form';
    return {
      field: field || 'form',
      message: item.message,
      targetId: reportFieldTarget(field || 'form'),
    };
  });
}

function sellerStatusLabel(status: string | null | undefined): string {
  if (status === 'verified') return 'Student status verified';
  if (status === 'pending-id-check') return 'Student ID check pending';
  return 'Community member';
}

export function ListingPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const locationState = (location.state ?? null) as LocationState | null;

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<DetailState | null>(null);

  const [fulfilment, setFulfilment] = useState<FulfilmentMethod>('collection');
  const [addressLine, setAddressLine] = useState('');
  const [postcode, setPostcode] = useState('');
  const [buyErrors, setBuyErrors] = useState<FieldError[]>([]);
  const [buyError, setBuyError] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [recordedMode, setRecordedMode] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportErrors, setReportErrors] = useState<FieldError[]>([]);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const key = `${id}|${attempt}`;
  const current = state?.key === key ? state : null;

  usePageTitle(
    current?.listing
      ? `${current.listing.title} — Used parts — ReLoop Tech`
      : 'Used part — ReLoop Tech',
  );

  useEffect(() => {
    if (!id) return;
    let active = true;
    const currentKey = `${id}|${attempt}`;
    getListing(id)
      .then((result) => {
        if (!active) return;
        setState({ key: currentKey, listing: result, notFound: false, error: false });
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

  const returnedPaid = searchParams.get('paid') === '1';
  const returnedCancelled = searchParams.get('cancelled') === '1';
  const returnNotice = locationState?.notice ?? null;

  if (!id || current?.notFound) {
    return (
      <section className="section section--paper">
        <div className="container">
          <EmptyState
            icon={ImageOff}
            headingLevel="h1"
            title="We couldn't find that listing"
            description="It may have been removed, sold privately, or the link may be wrong. Browse the used parts marketplace to find another part."
            action={
              <Link to="/market" className="btn btn--primary">
                Browse used parts
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  if (!current) {
    return (
      <div className="container section section--tight" role="status" aria-live="polite" aria-busy="true">
        <p className="muted">Loading listing…</p>
      </div>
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
            <Link to="/market" className="btn btn--outline">
              Back to used parts
            </Link>
          </p>
        </div>
      </section>
    );
  }

  const listing = current.listing;
  const seller = listing.seller;
  const sellerName = seller?.displayName ?? 'ReLoop seller';
  const sellerMeta = `${seller?.memberSince ? `On ReLoop since ${formatMonthYear(seller.memberSince)}` : 'ReLoop seller'} · ${sellerStatusLabel(seller?.studentStatus)}`;
  const sellerInitial = sellerName.trim().charAt(0).toUpperCase() || 'R';

  const photos = listing.imageIds.map((imageId, index) => ({
    id: imageId,
    src: imageUrl(imageId),
    alt: `${listing.title} photo ${index + 1}`,
  }));

  const totalResult = calculateOrderTotal({
    itemPence: listing.pricePence,
    fulfilment,
  }) as { totalPence: number } | null;
  const totalPence = totalResult?.totalPence ?? listing.pricePence;

  const signInNext = encodeURIComponent(`/market/${listing.id}`);
  const isOwner = Boolean(user && user.id === listing.sellerId);
  const buyErrorFor = (field: string) =>
    buyErrors.find((error) => error.field === field)?.message;
  const reportErrorFor = (field: string) =>
    reportErrors.find((error) => error.field === field)?.message;

  function chooseFulfilment(next: FulfilmentMethod) {
    setFulfilment(next);
    setBuyError(null);
    if (next === 'collection') {
      setBuyErrors((previous) =>
        previous.filter((error) => error.field !== 'addressLine' && error.field !== 'postcode'),
      );
    }
  }

  function updateAddressLine(value: string) {
    setAddressLine(value);
    setBuyErrors((previous) => previous.filter((error) => error.field !== 'addressLine'));
    setBuyError(null);
  }

  function updatePostcode(value: string) {
    setPostcode(value);
    setBuyErrors((previous) => previous.filter((error) => error.field !== 'postcode'));
    setBuyError(null);
  }

  function handleBuy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;

    const parsed = orderCreateSchema.safeParse({
      listingId: listing.id,
      fulfilment,
      addressLine,
      postcode,
    });
    if (!parsed.success) {
      const issues = parsed.error.issues as Array<{
        path: Array<string | number>;
        message: string;
      }>;
      setBuyErrors(toBuyFieldErrors(issues));
      setBuyError(null);
      return;
    }

    setBuyErrors([]);
    setBuyError(null);
    setBuying(true);
    createOrder({
      listingId: listing.id,
      fulfilment,
      addressLine: addressLine.trim(),
      postcode: postcode.trim(),
    })
      .then((result) => {
        if (result.checkoutUrl) {
          window.location.assign(result.checkoutUrl);
          return;
        }
        if (result.payments.mode === 'recorded') {
          setPlacedOrder(result.order ?? null);
          setRecordedMode(true);
          setState((previous) =>
            previous && previous.listing
              ? { ...previous, listing: { ...previous.listing, status: 'reserved' } }
              : previous,
          );
          return;
        }
        setBuyError('We could not start the payment page. Please try again in a moment.');
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 422 && error.details.length > 0) {
            setBuyErrors(toBuyFieldErrors(error.details));
            return;
          }
          if (error.status === 409) {
            setBuyError(error.message);
            setAttempt((value) => value + 1);
            return;
          }
          if (error.status === 401) {
            setBuyError('Please sign in to buy this part. Your session may have expired.');
            return;
          }
          setBuyError(error.message);
          return;
        }
        setBuyError('We could not start checkout. Check your connection and try again.');
      })
      .finally(() => {
        setBuying(false);
      });
  }

  function handleReportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = reportSchema.safeParse({ reason: reportReason, details: reportDetails });
    if (!parsed.success) {
      const issues = parsed.error.issues as Array<{
        path: Array<string | number>;
        message: string;
      }>;
      setReportErrors(toReportFieldErrors(issues));
      setReportError(null);
      return;
    }

    setReportErrors([]);
    setReportError(null);
    setReportSubmitting(true);
    reportListing(listing.id, { reason: reportReason, details: reportDetails.trim() })
      .then(() => {
        setReportDone(true);
        setReportOpen(false);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 422 && error.details.length > 0) {
            setReportErrors(toReportFieldErrors(error.details));
            return;
          }
          if (error.status === 401) {
            setReportError('Please sign in to report a listing. Your session may have expired.');
            return;
          }
          if (error.status === 404) {
            setAttempt((value) => value + 1);
            return;
          }
          setReportError(error.message);
          return;
        }
        setReportError('We could not send your report. Check your connection and try again.');
      })
      .finally(() => {
        setReportSubmitting(false);
      });
  }

  return (
    <>
      <section className="section section--paper mp-section-tight">
        <div className="container">
          <nav className="mp-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/market">Used parts</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{listing.title}</span>
          </nav>

          <div className="mp-stack">
            {returnNotice ? (
              <div className="mp-notice mp-notice--success" role="status">
                <CheckCircle2 size={19} aria-hidden="true" />
                <span>{returnNotice}</span>
              </div>
            ) : null}

            {returnedPaid ? (
              <div className="mp-notice mp-notice--success" role="status">
                <CheckCircle2 size={19} aria-hidden="true" />
                <div className="mp-stack mp-stack--tight">
                  <p>
                    Payment received. We are confirming it with the provider — your order will show
                    as paid in your purchases as soon as it is ready.
                  </p>
                  <p>
                    <Link to="/account/purchases">Go to your purchases dashboard</Link>
                  </p>
                </div>
              </div>
            ) : null}

            {returnedCancelled ? (
              <div className="mp-notice mp-notice--info" role="status">
                <Clock size={19} aria-hidden="true" />
                <span>Payment was cancelled. Nothing has been charged — you can try again when you are ready.</span>
              </div>
            ) : null}

            <div className="mp-row mp-row--between">
              <div className="mp-stack mp-stack--tight">
                <p className="eyebrow">
                  {partCategoryLabel(listing.category)} <span aria-hidden="true">·</span>{' '}
                  {listing.brand} {listing.model}
                </p>
                <h1 className="listing-detail__title">{listing.title}</h1>
                <div className="listing-detail__meta">
                  <ConditionBadge condition={listing.condition} />
                  {listing.status !== 'active' ? (
                    <span className={`mp-badge ${listingStatusTone(listing.status)}`}>
                      {listingStatusLabel(listing.status)}
                    </span>
                  ) : null}
                  <span className="muted">
                    Listed {formatDateOnly(listing.publishedAt ?? listing.createdAt)}
                  </span>
                </div>
              </div>
              <Link to="/market" className="btn btn--outline">
                <ArrowLeft size={17} aria-hidden="true" />
                All used parts
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="listing-detail">
            <div className="listing-detail__info">
              <section className="mp-panel mp-stack" aria-labelledby="listing-photos-title">
                <div>
                  <h2 id="listing-photos-title">Photos of the actual part</h2>
                  <p className="muted">
                    Real seller photos, shown unaltered. Select a thumbnail or open the zoom view for
                    a closer look.
                  </p>
                </div>
                <PhotoGallery images={photos} title={`Photos of ${listing.title}`} />
              </section>

              <section className="mp-panel mp-stack" aria-labelledby="listing-details-title">
                <h2 id="listing-details-title">Part details</h2>
                <dl className="mp-definition">
                  <div className="mp-definition__row">
                    <dt>Brand</dt>
                    <dd>{listing.brand}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Model</dt>
                    <dd>{listing.model}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Category</dt>
                    <dd>{partCategoryLabel(listing.category)}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Condition</dt>
                    <dd>{partConditionLabel(listing.condition)}</dd>
                  </div>
                  {listing.compatibility?.trim() ? (
                    <div className="mp-definition__row">
                      <dt>Compatibility</dt>
                      <dd className="mp-prose">{listing.compatibility}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>

              <section className="mp-panel mp-stack" aria-labelledby="listing-description-title">
                <h2 id="listing-description-title">Description</h2>
                <p className="mp-prose">{listing.description}</p>
              </section>

              <section className="mp-panel mp-stack" aria-labelledby="listing-defects-title">
                <h2 id="listing-defects-title">Disclosed defects</h2>
                <p className="mp-prose">{listing.defects}</p>
              </section>

              <section className="mp-panel mp-stack" aria-labelledby="listing-seller-title">
                <h2 id="listing-seller-title">Seller</h2>
                <div className="seller-card">
                  <span className="seller-card__avatar" aria-hidden="true">
                    {sellerInitial}
                  </span>
                  <div className="seller-card__copy">
                    <strong>{sellerName}</strong>
                    <span>{sellerMeta}</span>
                  </div>
                </div>
                <p className="muted">
                  ReLoop holds your payment until you confirm you received the part. The seller is
                  paid after that.
                </p>
              </section>

              {user && !isOwner ? (
                <section className="mp-panel mp-stack" aria-labelledby="listing-report-title">
                  <h2 id="listing-report-title">Report this listing</h2>
                  {reportDone ? (
                    <div className="mp-notice mp-notice--success" role="status">
                      <CheckCircle2 size={19} aria-hidden="true" />
                      <span>Thanks — our moderators will review this report.</span>
                    </div>
                  ) : reportOpen ? (
                    <form className="mp-form" onSubmit={handleReportSubmit} noValidate>
                      <ErrorSummary errors={reportErrors} headingId="report-error-summary" />
                      {reportError ? (
                        <div className="inline-alert inline-alert--error" role="alert">
                          <CircleAlert size={20} aria-hidden="true" />
                          <div>
                            <p>{reportError}</p>
                          </div>
                        </div>
                      ) : null}
                      <SelectField
                        id="field-report-reason"
                        label="Reason for reporting"
                        value={reportReason}
                        onChange={(event) => {
                          setReportReason(event.target.value);
                          setReportErrors((previous) =>
                            previous.filter((error) => error.field !== 'reason'),
                          );
                          setReportError(null);
                        }}
                        error={reportErrorFor('reason')}
                        required
                      >
                        <option value="">Choose a reason</option>
                        {REPORT_REASON_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </SelectField>
                      <TextAreaField
                        id="field-report-details"
                        label="What is wrong with this listing?"
                        value={reportDetails}
                        onChange={(event) => {
                          setReportDetails(event.target.value);
                          setReportErrors((previous) =>
                            previous.filter((error) => error.field !== 'details'),
                          );
                          setReportError(null);
                        }}
                        error={reportErrorFor('details')}
                        hint="Tell the moderators what you noticed. At least 5 characters."
                        rows={3}
                        maxLength={1000}
                        required
                      />
                      <div className="mp-actions">
                        <button
                          type="submit"
                          className="btn btn--primary"
                          disabled={reportSubmitting}
                        >
                          <Flag size={16} aria-hidden="true" />
                          {reportSubmitting ? 'Sending report…' : 'Submit report'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--outline"
                          disabled={reportSubmitting}
                          onClick={() => {
                            setReportOpen(false);
                            setReportErrors([]);
                            setReportError(null);
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="muted">
                        If this listing is misleading, prohibited or fraudulent, tell our moderators.
                      </p>
                      <div className="mp-actions">
                        <button
                          type="button"
                          className="btn btn--outline"
                          onClick={() => {
                            setReportOpen(true);
                            setReportError(null);
                          }}
                        >
                          <Flag size={16} aria-hidden="true" />
                          Report this listing
                        </button>
                      </div>
                    </>
                  )}
                </section>
              ) : null}

              {!user ? (
                <section className="mp-panel mp-stack" aria-labelledby="listing-report-title">
                  <h2 id="listing-report-title">Report this listing</h2>
                  <p className="muted">
                    <Link to={`/login?next=${signInNext}`}>Sign in</Link> to report a misleading or
                    prohibited listing.
                  </p>
                </section>
              ) : null}
            </div>

            <aside className="mp-aside" aria-label="Price and purchase">
              <div className="buy-panel">
                <div className="buy-panel__price">
                  <div>
                    <p className="eyebrow">Price</p>
                    <p className="mp-price">{formatMoney(listing.pricePence)}</p>
                  </div>
                  <ConditionBadge condition={listing.condition} />
                </div>

                {recordedMode && (placedOrder || listing.status === 'reserved') ? (
                  <div className="mp-notice mp-notice--warning" role="status">
                    <Banknote size={19} aria-hidden="true" />
                    <div className="mp-stack mp-stack--tight">
                      <p>
                        <strong>Pay on collection — an admin will mark this paid.</strong>
                      </p>
                      <p>
                        {placedOrder ? (
                          <>
                            Order <strong>{placedOrder.reference}</strong> is reserved for you. Pay{' '}
                            {formatMoney(placedOrder.amount.totalPence)} at the ReLoop studio when
                            you collect, quoting reference {placedOrder.reference}. An admin will
                            record the payment against this order.
                          </>
                        ) : (
                          <>
                            Your order is reserved. Pay {formatMoney(totalPence)} at the ReLoop
                            studio when you collect. An admin will record the payment against this
                            order.
                          </>
                        )}
                      </p>
                      <p>
                        <Link
                          to={
                            placedOrder
                              ? `/account/purchases?order=${encodeURIComponent(placedOrder.id)}`
                              : '/account/purchases'
                          }
                        >
                          Go to your purchases dashboard
                        </Link>
                      </p>
                    </div>
                  </div>
                ) : listing.status === 'reserved' ? (
                  <div className="mp-notice mp-notice--warning" role="status">
                    <Clock size={19} aria-hidden="true" />
                    <span>
                      This listing is reserved while a buyer pays. If the payment does not complete,
                      it returns to active.
                    </span>
                  </div>
                ) : listing.status === 'sold' ? (
                  <div className="mp-notice mp-notice--info" role="status">
                    <CheckCircle2 size={19} aria-hidden="true" />
                    <span>This part has been sold and is no longer available.</span>
                  </div>
                ) : listing.status !== 'active' ? (
                  <div className="mp-notice mp-notice--info" role="status">
                    <PackageSearch size={19} aria-hidden="true" />
                    <span>This listing is not available to buy right now.</span>
                  </div>
                ) : !user ? (
                  <div className="mp-notice mp-notice--info" role="status">
                    <ShieldCheck size={19} aria-hidden="true" />
                    <div className="mp-stack mp-stack--tight">
                      <p>
                        <strong>Sign in to buy this part.</strong>
                      </p>
                      <p>
                        Buying is protected by your ReLoop account so you can track the order and
                        confirm receipt.
                      </p>
                      <div className="mp-actions">
                        <Link to={`/login?next=${signInNext}`} className="btn btn--primary">
                          Sign in to buy
                        </Link>
                        <Link to={`/register?next=${signInNext}`} className="btn btn--outline">
                          Create an account
                        </Link>
                      </div>
                    </div>
                  </div>
                ) : isOwner ? (
                  <div className="mp-notice mp-notice--info" role="status">
                    <PackageSearch size={19} aria-hidden="true" />
                    <div className="mp-stack mp-stack--tight">
                      <p>
                        <strong>This is your listing.</strong> You cannot buy your own part.
                      </p>
                      <p>
                        <Link to="/account/listings">Manage your listings</Link>
                      </p>
                    </div>
                  </div>
                ) : (
                  <form className="mp-stack" onSubmit={handleBuy} noValidate>
                    <ErrorSummary errors={buyErrors} headingId="buy-error-summary" />
                    {buyError ? (
                      <div className="inline-alert inline-alert--error" role="alert">
                        <CircleAlert size={20} aria-hidden="true" />
                        <div>
                          <p>{buyError}</p>
                        </div>
                      </div>
                    ) : null}

                    <fieldset
                      className="buy-panel__fieldset"
                      id="field-fulfilment"
                      tabIndex={-1}
                    >
                      <legend className="field__label">How do you want it?</legend>
                      <label className="buy-panel__radio">
                        <input
                          type="radio"
                          name="fulfilment"
                          value="collection"
                          checked={fulfilment === 'collection'}
                          onChange={() => chooseFulfilment('collection')}
                        />
                        <span>
                          <strong>Collect from the ReLoop London studio</strong>
                          <small>Free · arrange a time with the seller after paying</small>
                        </span>
                        <span className="mp-price mp-price--sm">Free</span>
                      </label>
                      <label className="buy-panel__radio">
                        <input
                          type="radio"
                          name="fulfilment"
                          value="postage"
                          checked={fulfilment === 'postage'}
                          onChange={() => chooseFulfilment('postage')}
                        />
                        <span>
                          <strong>Tracked UK postage</strong>
                          <small>Flat rate, sent to your delivery address</small>
                        </span>
                        <span className="mp-price mp-price--sm">
                          {formatMoney(MARKETPLACE_POSTAGE_PENCE)}
                        </span>
                      </label>
                    </fieldset>

                    {fulfilment === 'postage' ? (
                      <>
                        <TextField
                          id="field-addressLine"
                          label="Delivery address"
                          value={addressLine}
                          onChange={(event) => updateAddressLine(event.target.value)}
                          error={buyErrorFor('addressLine')}
                          hint="Include your flat, room or building name if needed."
                          autoComplete="street-address"
                          maxLength={120}
                          required
                        />
                        <TextField
                          id="field-postcode"
                          label="Postcode"
                          value={postcode}
                          onChange={(event) => updatePostcode(event.target.value)}
                          error={buyErrorFor('postcode')}
                          autoComplete="postal-code"
                          maxLength={12}
                          required
                        />
                      </>
                    ) : null}

                    <div className="buy-panel__total">
                      <span>
                        Total · {fulfilmentLabel(fulfilment)}
                        {fulfilment === 'postage'
                          ? ` (+ ${formatMoney(MARKETPLACE_POSTAGE_PENCE)})`
                          : ''}
                      </span>
                      <strong>{formatMoney(totalPence)}</strong>
                    </div>

                    <button
                      type="submit"
                      className="btn btn--primary btn--lg"
                      disabled={buying}
                    >
                      <CreditCard size={18} aria-hidden="true" />
                      {buying ? 'Starting secure checkout…' : `Buy for ${formatMoney(totalPence)}`}
                    </button>
                    <p className="mp-price-note">
                      <ShieldCheck size={15} aria-hidden="true" /> You will be taken to a secure
                      payment page. ReLoop holds your payment until you confirm you received the
                      part.
                    </p>
                  </form>
                )}
              </div>

              <div className="mp-panel mp-panel--cream mp-stack">
                <h2>Buying safely</h2>
                <ul className="mp-hero__facts">
                  <li>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Real seller photos only — placeholder shown if a photo is missing.
                  </li>
                  <li>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Condition and disclosed defects are shown before you pay.
                  </li>
                  <li>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Seller payout is released only after you confirm receipt.
                  </li>
                </ul>
                <div className="mp-actions">
                  <Link to="/market" className="btn btn--outline">
                    Browse used parts
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}

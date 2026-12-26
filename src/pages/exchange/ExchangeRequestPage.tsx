import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CircleAlert,
  Clock,
  CreditCard,
  ImageOff,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { TradeIn } from '../../types';
import { EXCHANGE_POSTAGE_PENCE } from '../../../shared/parts-pricing.js';
import {
  cancelExchangeRequest,
  checkoutExchangeRequest,
  getExchangeRequest,
} from '../../lib/api-exchange';
import { ApiError } from '../../lib/api';
import {
  formatAge,
  fulfilmentLabel,
  partCategoryLabel,
  partConditionLabel,
  tradeInStatusDescription,
  tradeInStatusLabel,
  tradeInStatusTone,
} from '../../lib/exchange';
import { formatDateOnly, formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import { usePageTitle } from '../../lib/usePageTitle';
import { PhotoGallery } from '../../components/parts/PhotoGallery';
import { ExchangeSummary } from '../../components/parts/ExchangeSummary';
import { EmptyState } from '../../components/parts/EmptyState';
import { StatusTimeline, type TimelineEntry } from '../../components/parts/StatusTimeline';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';

interface LocationState {
  notice?: string;
}

function timelineFor(request: TradeIn): TimelineEntry[] {
  const history = request.history ?? [];
  return history.map((entry, index) => {
    const isLast = index === history.length - 1;
    let state: TimelineEntry['state'] = 'done';
    if (entry.status === 'rejected') state = 'danger';
    else if (isLast && request.status !== 'completed') state = 'current';
    return {
      id: `${entry.status}-${index}-${entry.at}`,
      title: tradeInStatusLabel(entry.status),
      meta: formatDateTime(entry.at),
      note: entry.note,
      state,
    };
  });
}

export function ExchangeRequestPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = (location.state ?? null) as LocationState | null;

  const [request, setRequest] = useState<TradeIn | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [notFound, setNotFound] = useState(!id);
  const [loadError, setLoadError] = useState(false);

  const [createdNotice, setCreatedNotice] = useState<string | null>(locationState?.notice ?? null);
  const [cancelled, setCancelled] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [recordedMode, setRecordedMode] = useState(false);

  const returnedFromPayment = searchParams.get('paid') === '1';

  usePageTitle(
    request
      ? `${request.reference} — Exchange request — ReLoop Tech`
      : 'Exchange request — ReLoop Tech',
  );

  const loadRequest = useCallback(async () => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setLoadError(false);
    try {
      const result = await getExchangeRequest(id);
      setRequest(result);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    getExchangeRequest(id)
      .then((result) => {
        if (!active) return;
        setRequest(result);
        setNotFound(false);
        setLoadError(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function handleWithdraw() {
    if (!request) return;
    setWithdrawBusy(true);
    setWithdrawError(null);
    try {
      await cancelExchangeRequest(request.id);
      setCancelled(true);
      setWithdrawOpen(false);
      setCreatedNotice(null);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 404) {
          setWithdrawOpen(false);
          setNotFound(true);
        } else if (error.status === 409) {
          setWithdrawOpen(false);
          setWithdrawError(error.message);
          await loadRequest();
        } else {
          setWithdrawError(error.message);
        }
      } else {
        setWithdrawError(
          'We could not withdraw this request. Check your connection and try again.',
        );
      }
    } finally {
      setWithdrawBusy(false);
    }
  }

  async function handlePay() {
    if (!request) return;
    setPaying(true);
    setPayError(null);
    try {
      const result = await checkoutExchangeRequest(request.id);
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      if (result.payments.mode === 'recorded') {
        setRecordedMode(true);
        return;
      }
      // A provider may return no URL if it is temporarily unable to start a session.
      setPayError('We could not start the payment page. Please try again in a moment.');
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setPayError(error.message);
          await loadRequest();
        } else {
          setPayError(error.message);
        }
      } else {
        setPayError('We could not start the payment page. Check your connection and try again.');
      }
    } finally {
      setPaying(false);
    }
  }

  if (loading) {
    return (
      <div className="container section section--tight" role="status" aria-live="polite">
        <p className="muted">Loading exchange request…</p>
      </div>
    );
  }

  if (cancelled && request) {
    return (
      <section className="section section--paper">
        <div className="container mp-stack">
          <div className="mp-notice mp-notice--success" role="status">
            <CheckCircle2 size={19} aria-hidden="true" />
            <span>
              Exchange request <strong>{request.reference}</strong> was withdrawn. Nothing has been
              charged.
            </span>
          </div>
          <div className="mp-actions">
            <Link to="/account/exchanges" className="btn btn--primary">
              Back to your exchange requests
            </Link>
            <Link to="/exchange/parts" className="btn btn--outline">
              Browse exchange parts
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (notFound) {
    return (
      <section className="section section--paper">
        <div className="container">
          <EmptyState
            icon={ImageOff}
            title="We couldn't find that exchange request"
            description="It may have been withdrawn, or it belongs to another account. Check your exchange requests to find the right reference."
            action={
              <Link to="/account/exchanges" className="btn btn--primary">
                My exchange requests
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  if (loadError || !request) {
    return (
      <section className="section section--paper">
        <div className="container mp-stack">
          <div className="inline-alert inline-alert--error" role="alert">
            <CircleAlert size={20} aria-hidden="true" />
            <div>
              <p>We could not load this exchange request. Check your connection and try again.</p>
              <button type="button" className="inline-alert__action" onClick={() => void loadRequest()}>
                <RefreshCw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
          <p>
            <Link to="/account/exchanges" className="btn btn--outline">
              Back to exchange requests
            </Link>
          </p>
        </div>
      </section>
    );
  }

  const photos = (request.imageIds ?? []).map((imageId, index) => ({
    id: imageId,
    src: imageUrl(imageId),
    alt: `Old part photo ${index + 1} for ${request.reference}`,
  }));

  const timeline = timelineFor(request);
  const valuation = request.valuation;
  const payable = request.pricing.payablePence;
  const paid = request.payment.status === 'paid';
  const approvedUnpaid =
    request.status === 'approved' &&
    (request.payment.status === 'unpaid' || request.payment.status === 'pending') &&
    payable > 0;
  const canWithdraw = request.status === 'pending';
  const showRecordedPanel = recordedMode && !paid && !cancelled;
  const paymentNotice =
    returnedFromPayment && paid
      ? `Payment received for exchange request ${request.reference}.`
      : returnedFromPayment && !paid
        ? 'We are confirming your payment with the provider. Refresh in a moment if the status has not updated.'
        : null;

  return (
    <>
      <section className="section section--paper mp-section-tight">
        <div className="container">
          <nav className="mp-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/account">Account</Link>
            <span aria-hidden="true">/</span>
            <Link to="/account/exchanges">Exchange requests</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{request.reference}</span>
          </nav>

          <div className="mp-stack">
            <div className="mp-row mp-row--between">
              <div className="mp-stack mp-stack--tight">
                <p className="eyebrow">Exchange request</p>
                <h1>{request.reference}</h1>
                <div className="listing-detail__meta">
                  <span className={`mp-badge ${tradeInStatusTone(request.status)}`}>
                    {tradeInStatusLabel(request.status)}
                  </span>
                  <span className="muted">
                    Submitted {formatDateOnly(request.createdAt)}
                  </span>
                </div>
                <p className="muted">{tradeInStatusDescription(request.status)}</p>
              </div>
              <Link to="/account/exchanges" className="btn btn--outline">
                <ArrowLeft size={17} aria-hidden="true" />
                All exchange requests
              </Link>
            </div>

            {createdNotice ? (
              <div className="mp-notice mp-notice--success" role="status">
                <CheckCircle2 size={19} aria-hidden="true" />
                <span>{createdNotice}</span>
              </div>
            ) : null}

            {paymentNotice ? (
              <div
                className={`mp-notice ${paid ? 'mp-notice--success' : 'mp-notice--info'}`}
                role="status"
              >
                {paid ? (
                  <CheckCircle2 size={19} aria-hidden="true" />
                ) : (
                  <Clock size={19} aria-hidden="true" />
                )}
                <span>{paymentNotice}</span>
              </div>
            ) : null}

            {withdrawError ? (
              <div className="inline-alert inline-alert--error" role="alert">
                <CircleAlert size={20} aria-hidden="true" />
                <div>
                  <p>{withdrawError}</p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="mp-layout">
            <div className="mp-stack">
              <section className="mp-panel mp-stack" aria-labelledby="request-progress-title">
                <div>
                  <h2 id="request-progress-title">Progress</h2>
                  <p className="muted">
                    Every step is recorded as your request moves through assessment.
                  </p>
                </div>
                <StatusTimeline entries={timeline} ariaLabel="Exchange request status history" />
              </section>

              {valuation?.rejectionReason ? (
                <section className="mp-panel mp-stack" aria-labelledby="request-outcome-title">
                  <h2 id="request-outcome-title">Assessment outcome</h2>
                  <div className="mp-notice mp-notice--danger" role="status">
                    <XCircle size={19} aria-hidden="true" />
                    <span>
                      <strong>We couldn&rsquo;t accept this trade-in.</strong>{' '}
                      {valuation.rejectionReason}
                    </span>
                  </div>
                  <p className="muted">
                    You can still keep using the part, or list it yourself on the{' '}
                    <Link to="/market/new">used-parts market</Link>. If something looks wrong,
                    reply to the ReLoop studio with reference {request.reference}.
                  </p>
                </section>
              ) : null}

              {valuation && valuation.assessedValuePence !== null ? (
                <section className="mp-panel mp-stack" aria-labelledby="request-valuation-title">
                  <div>
                    <h2 id="request-valuation-title">Confirmed trade-in value</h2>
                    <p className="mp-price">{formatMoney(valuation.assessedValuePence)}</p>
                    <p className="mp-price-note">
                      Assessed {formatDateTime(valuation.assessedAt)}
                      {valuation.notes ? ` · ${valuation.notes}` : ''}
                    </p>
                  </div>
                </section>
              ) : !valuation?.rejectionReason ? (
                <section className="mp-panel mp-stack" aria-labelledby="request-valuation-title">
                  <div>
                    <h2 id="request-valuation-title">Indicative trade-in value</h2>
                    <p className="mp-price">{formatMoney(request.estimatePence)}</p>
                    <p className="mp-price-note">
                      Indicative only. An assessor confirms the value from your photos. Your final
                      balance appears here before you pay.
                    </p>
                  </div>
                </section>
              ) : null}

              <section className="mp-panel mp-stack" aria-labelledby="request-photos-title">
                <div>
                  <h2 id="request-photos-title">Photos of your old part</h2>
                  <p className="muted">
                    Private to you and the ReLoop assessor. Only real photos of your actual part are
                    shown.
                  </p>
                </div>
                <PhotoGallery
                  images={photos}
                  title={`Old part photos for ${request.reference}`}
                />
              </section>

              <section className="mp-panel mp-stack" aria-labelledby="request-old-part-title">
                <h2 id="request-old-part-title">Your old part</h2>
                <dl className="mp-definition">
                  <div className="mp-definition__row">
                    <dt>Brand &amp; model</dt>
                    <dd>
                      {request.oldPart.brand} {request.oldPart.model}
                    </dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Category</dt>
                    <dd>{partCategoryLabel(request.oldPart.category)}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Condition</dt>
                    <dd>{partConditionLabel(request.oldPart.condition)}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Age</dt>
                    <dd>{formatAge(request.oldPart.ageMonths)}</dd>
                  </div>
                  {request.oldPart.specs ? (
                    <div className="mp-definition__row">
                      <dt>Specs</dt>
                      <dd>{request.oldPart.specs}</dd>
                    </div>
                  ) : null}
                  <div className="mp-definition__row">
                    <dt>Faults &amp; wear</dt>
                    <dd>{request.oldPart.defects}</dd>
                  </div>
                </dl>
              </section>

              <section className="mp-panel mp-stack" aria-labelledby="request-handover-title">
                <h2 id="request-handover-title">Handover &amp; contact</h2>
                <dl className="mp-definition">
                  <div className="mp-definition__row">
                    <dt>Handover</dt>
                    <dd>{fulfilmentLabel(request.fulfilment)}</dd>
                  </div>
                  {request.fulfilment === 'postage' && request.address ? (
                    <div className="mp-definition__row">
                      <dt>Address</dt>
                      <dd>
                        {request.address.addressLine}, {request.address.postcode}
                      </dd>
                    </div>
                  ) : null}
                  <div className="mp-definition__row">
                    <dt>Name</dt>
                    <dd>{request.contact.name}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Email</dt>
                    <dd>{request.contact.email}</dd>
                  </div>
                  <div className="mp-definition__row">
                    <dt>Phone</dt>
                    <dd>{request.contact.phone}</dd>
                  </div>
                </dl>
                {request.fulfilment === 'postage' ? (
                  <p className="mp-notice mp-notice--info">
                    <PackageSearch size={18} aria-hidden="true" />
                    <span>
                      A flat {formatMoney(EXCHANGE_POSTAGE_PENCE)} tracked postage is included in
                      your balance. We will send the tracked label once your trade-in is approved.
                    </span>
                  </p>
                ) : (
                  <p className="mp-notice mp-notice--info">
                    <PackageSearch size={18} aria-hidden="true" />
                    <span>
                      Collection from the ReLoop London studio is free. We will confirm a time with
                      you once your trade-in is approved.
                    </span>
                  </p>
                )}
              </section>
            </div>

            <aside className="mp-aside" aria-label="Price and payment">
              <ExchangeSummary
                pricing={request.pricing}
                title="Price breakdown"
                note="Confirmed against your approved trade-in value."
              />

              <div className="mp-panel mp-stack">
                <h2 id="request-payment-title">Payment</h2>

                {cancelled ? null : paid ? (
                  <>
                    <div className="mp-notice mp-notice--success" role="status">
                      <ShieldCheck size={19} aria-hidden="true" />
                      <span>
                        {payable === 0
                          ? 'Nothing to pay — your trade-in credit covers this exchange in full.'
                          : `Paid${request.payment.paidAt ? ` on ${formatDateOnly(request.payment.paidAt)}` : ''}.`}
                        {request.payment.provider === 'recorded'
                          ? ' Payment recorded by the ReLoop studio.'
                          : ''}
                      </span>
                    </div>
                    {request.status === 'completed' ? (
                      <p className="muted">This exchange is complete. No further payment is due.</p>
                    ) : request.status === 'approved' ? (
                      <p className="muted">
                        Your exchange is approved and paid. The studio will arrange your handover.
                      </p>
                    ) : null}
                  </>
                ) : showRecordedPanel ? (
                  <div className="mp-notice mp-notice--warning" role="status">
                    <Banknote size={19} aria-hidden="true" />
                    <div>
                      <p>
                        <strong>Pay on collection — an admin will mark this paid.</strong>
                      </p>
                      <p>
                        Card payments are not enabled on this server yet. Pay{' '}
                        {formatMoney(payable)} at the ReLoop studio when you collect, quoting
                        reference {request.reference}. The studio will record the payment against
                        this request.
                      </p>
                      <p>
                        <Link to="/account">Go to your account dashboard</Link>
                      </p>
                    </div>
                  </div>
                ) : approvedUnpaid ? (
                  <>
                    {payError ? (
                      <div className="inline-alert inline-alert--error" role="alert">
                        <CircleAlert size={19} aria-hidden="true" />
                        <div>
                          <p>{payError}</p>
                        </div>
                      </div>
                    ) : null}
                    <p className="muted">
                      {request.payment.status === 'pending'
                        ? 'Your previous payment attempt was not completed. You can safely try again below.'
                        : 'Your trade-in is approved. Pay the difference to complete your exchange.'}
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary btn--lg"
                      onClick={() => void handlePay()}
                      disabled={paying}
                    >
                      <CreditCard size={18} aria-hidden="true" />
                      {paying
                        ? 'Starting secure payment…'
                        : `Pay difference ${formatMoney(payable)}`}
                    </button>
                    <p className="mp-price-note">
                      <ShieldCheck size={15} aria-hidden="true" /> You will be taken to a secure
                      payment page. Nothing is charged automatically.
                    </p>
                  </>
                ) : request.status === 'approved' && request.payment.status === 'pending' ? (
                  <div className="mp-notice mp-notice--info" role="status">
                    <Clock size={19} aria-hidden="true" />
                    <span>
                      Payment is pending with the provider. If you have just paid, refresh this page
                      in a moment.
                    </span>
                  </div>
                ) : request.status === 'rejected' ? (
                  <div className="mp-notice mp-notice--danger" role="status">
                    <XCircle size={19} aria-hidden="true" />
                    <span>No payment is due because this request was not approved.</span>
                  </div>
                ) : request.status === 'completed' ? (
                  <div className="mp-notice mp-notice--success" role="status">
                    <CheckCircle2 size={19} aria-hidden="true" />
                    <span>This exchange is complete. No further payment is due.</span>
                  </div>
                ) : (
                  <div className="mp-notice mp-notice--info" role="status">
                    <Clock size={19} aria-hidden="true" />
                    <span>
                      {request.payment.status === 'pending'
                        ? 'No action needed right now. You can pay once an assessor confirms your trade-in value.'
                        : 'You will be able to pay any difference once an assessor confirms your trade-in value.'}
                    </span>
                  </div>
                )}

                {canWithdraw ? (
                  <>
                    <button
                      type="button"
                      className="btn btn--outline"
                      onClick={() => {
                        setWithdrawError(null);
                        setWithdrawOpen(true);
                      }}
                    >
                      Withdraw request
                    </button>
                    <p className="mp-price-note">
                      You can withdraw while the request is pending. Once review starts it cannot be
                      withdrawn.
                    </p>
                  </>
                ) : null}
              </div>

              <div className="mp-panel mp-panel--cream mp-stack">
                <h2>Need help?</h2>
                <p className="muted">
                  Quote reference <strong>{request.reference}</strong> when you contact the ReLoop
                  studio about this exchange.
                </p>
                <div className="mp-actions">
                  <Link to="/account/exchanges" className="btn btn--outline">
                    My exchange requests
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={withdrawOpen && !cancelled}
        title={`Withdraw exchange request ${request.reference}?`}
        description="This removes the request and its photos from review. You will need to start a new exchange if you change your mind."
        confirmLabel="Withdraw request"
        cancelLabel="Keep request"
        tone="danger"
        busy={withdrawBusy}
        onConfirm={() => void handleWithdraw()}
        onCancel={() => {
          if (!withdrawBusy) setWithdrawOpen(false);
        }}
      />
    </>
  );
}

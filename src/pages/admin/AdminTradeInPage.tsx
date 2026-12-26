import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CircleAlert,
  Clock,
  ImageOff,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { assessmentSchema, rejectionSchema } from '../../../shared/parts-validation.js';
import type { FieldError, TradeIn } from '../../types';
import {
  assessTradeIn,
  completeTradeIn,
  getAdminTradeIn,
  openAdminTradeIn,
  markTradeInPaid,
  rejectTradeIn,
} from '../../lib/api-account';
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
import {
  paymentProviderLabel,
  paymentStatusLabel,
  paymentStatusTone,
} from '../../lib/orders';
import { formatDateOnly, formatDateTime } from '../../lib/dates';
import { formatMoney, poundsToPence } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import { useResource } from '../../lib/useResource';
import { TextAreaField, TextField } from '../../components/Field';
import { ErrorSummary } from '../../components/ErrorSummary';
import { PhotoGallery } from '../../components/parts/PhotoGallery';
import { ExchangeSummary } from '../../components/parts/ExchangeSummary';
import { StatusTimeline, type TimelineEntry } from '../../components/parts/StatusTimeline';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';
import { EmptyState } from '../../components/parts/EmptyState';

function studentStatusLabel(status: string | null | undefined): string {
  if (status === 'verified') return 'Student status verified';
  if (status === 'pending-id-check') return 'Student ID check pending';
  return 'Community member';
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

function assessFieldTarget(field: string): string {
  return field === 'notes' ? 'field-notes' : 'field-assessedValue';
}

export function AdminTradeInPage() {
  const { id = '' } = useParams();
  async function loadRequestForAssessment() {
    const request = await getAdminTradeIn(id);
    return request.status === 'pending' ? openAdminTradeIn(id) : request;
  }
  const resource = useResource<TradeIn>(
    `admin-trade-in|${id}`,
    loadRequestForAssessment,
    "We couldn't load that exchange request. Check your connection and try again.",
  );
  const request = resource.data;

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [assessErrors, setAssessErrors] = useState<FieldError[]>([]);
  const [assessing, setAssessing] = useState(false);

  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const [paymentDialog, setPaymentDialog] = useState<'paid' | 'complete' | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentDialogError, setPaymentDialogError] = useState<string | null>(null);

  function assessErrorFor(field: string): string | undefined {
    return assessErrors.find((error) => error.field === field)?.message;
  }

  function handleAssess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const rawValue = String(data.get('assessedValue') ?? '').trim();
    const notes = String(data.get('notes') ?? '').trim();

    const errors: FieldError[] = [];
    let pence: number | null = null;
    if (!rawValue) {
      errors.push({
        field: 'assessedValuePence',
        message: 'Enter the value you are offering',
        targetId: 'field-assessedValue',
      });
    } else {
      pence = poundsToPence(rawValue);
      if (pence === null) {
        errors.push({
          field: 'assessedValuePence',
          message: 'Enter the value in pounds like 41 or 41.50',
          targetId: 'field-assessedValue',
        });
      } else if (pence > 200000) {
        errors.push({
          field: 'assessedValuePence',
          message: 'Value must be £2,000 or less',
          targetId: 'field-assessedValue',
        });
      }
    }

    const parsed = assessmentSchema.safeParse({ assessedValuePence: pence ?? 0, notes });
    if (!parsed.success) {
      const issues = parsed.error.issues as Array<{
        path: Array<string | number>;
        message: string;
      }>;
      for (const issue of issues) {
        const field = issue.path.join('.') || 'form';
        if (field === 'assessedValuePence' && errors.some((error) => error.field === field)) {
          continue;
        }
        errors.push({
          field,
          message: issue.message,
          targetId: assessFieldTarget(field),
        });
      }
    }

    if (errors.length > 0 || pence === null) {
      setAssessErrors(errors);
      return;
    }

    setAssessErrors([]);
    setActionError(null);
    setActionNotice(null);
    setAssessing(true);
    assessTradeIn(id, { assessedValuePence: pence, notes })
      .then((updated) => {
        resource.setData(() => updated);
        setActionNotice(
          `Trade-in value approved at ${formatMoney(pence as number)}. The student has been notified.`,
        );
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 422 && error.details.length > 0) {
            setAssessErrors(
              error.details.map((detail) => ({
                field: detail.field,
                message: detail.message,
                targetId: assessFieldTarget(detail.field),
              })),
            );
            return;
          }
          if (error.status === 409) {
            setActionError(error.message);
            resource.retry();
            return;
          }
          setActionError(error.message);
          return;
        }
        setActionError('We could not save the assessment. Check your connection and try again.');
      })
      .finally(() => {
        setAssessing(false);
      });
  }

  function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = rejectionSchema.safeParse({ reason: rejectReason });
    if (!parsed.success) {
      setRejectError(
        parsed.error.issues[0]?.message ?? 'Give a short reason the student can act on',
      );
      return;
    }
    setRejectError(null);
    setRejectDialogOpen(true);
  }

  function confirmReject() {
    setRejecting(true);
    rejectTradeIn(id, rejectReason.trim())
      .then((updated) => {
        resource.setData(() => updated);
        setRejectDialogOpen(false);
        setRejectReason('');
        setActionError(null);
        setActionNotice(
          `Exchange request ${updated.reference} was rejected. The student has been notified with your reason.`,
        );
      })
      .catch((error: unknown) => {
        setRejectDialogOpen(false);
        if (error instanceof ApiError) {
          if (error.status === 409 || error.status === 422) {
            setActionError(error.message);
            resource.retry();
            return;
          }
          setActionError(error.message);
          return;
        }
        setActionError('We could not reject this request. Check your connection and try again.');
      })
      .finally(() => {
        setRejecting(false);
      });
  }

  function handlePaymentAction() {
    if (!paymentDialog) return;
    const actionType = paymentDialog;
    setPaymentBusy(true);
    setPaymentDialogError(null);
    const action = actionType === 'paid' ? markTradeInPaid(id) : completeTradeIn(id);
    action
      .then((updated) => {
        resource.setData(() => updated);
        setPaymentDialog(null);
        setActionError(null);
        setActionNotice(
          actionType === 'paid'
            ? `Payment recorded for ${updated.reference}. You can complete the handover once the student has collected the part.`
            : `Exchange request ${updated.reference} is complete. The student has been notified.`,
        );
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 409 || error.status === 404) {
            setPaymentDialog(null);
            setActionError(error.message);
            resource.retry();
            return;
          }
          setPaymentDialogError(error.message);
          return;
        }
        setPaymentDialogError('We could not update this exchange. Check your connection and try again.');
      })
      .finally(() => {
        setPaymentBusy(false);
      });
  }

  if (resource.loading) {
    return (
      <div className="dash__panel" aria-busy="true">
        <p className="muted" role="status">
          Loading exchange request…
        </p>
      </div>
    );
  }

  if (resource.status === 404) {
    return (
      <EmptyState
        icon={ImageOff}
        title="We couldn't find that exchange request"
        description="It may have been withdrawn by the student or the link may be wrong."
        action={
          <Link to="/admin/trade-ins" className="btn btn--primary">
            Assessment queue
          </Link>
        }
      />
    );
  }

  if (resource.error || !request) {
    return (
      <div className="dash__panel mp-stack">
        <div className="inline-alert inline-alert--error" role="alert">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <p>{resource.error ?? "We couldn't load that exchange request."}</p>
            <button type="button" className="inline-alert__action" onClick={resource.retry}>
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
        <p>
          <Link to="/admin/trade-ins" className="btn btn--outline">
            Back to assessment queue
          </Link>
        </p>
      </div>
    );
  }

  const photos = (request.imageIds ?? []).map((imageId, index) => ({
    id: imageId,
    src: imageUrl(imageId),
    alt: `Old part photo ${index + 1} for ${request.reference}`,
  }));
  const valuation = request.valuation;
  const studentName = request.student?.displayName ?? 'Student';
  const studentInitial = studentName.trim().charAt(0).toUpperCase() || 'S';
  const assessed = valuation?.assessedValuePence;

  return (
    <>
      <div className="mp-stack">
        <nav className="mp-breadcrumb" aria-label="Breadcrumb">
          <Link to="/admin">Admin</Link>
          <span aria-hidden="true">/</span>
          <Link to="/admin/trade-ins">Trade-ins</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{request.reference}</span>
        </nav>

        <div className="mp-row mp-row--between">
          <div className="mp-stack mp-stack--tight">
            <p className="eyebrow">Exchange request</p>
            <h1>{request.reference}</h1>
            <div className="listing-detail__meta">
              <span className={`mp-badge ${tradeInStatusTone(request.status)}`}>
                {tradeInStatusLabel(request.status)}
              </span>
              <span className="muted">Submitted {formatDateOnly(request.createdAt)}</span>
            </div>
            <p className="muted">{tradeInStatusDescription(request.status)}</p>
          </div>
          <Link to="/admin/trade-ins" className="btn btn--outline">
            <ArrowLeft size={17} aria-hidden="true" />
            Assessment queue
          </Link>
        </div>

        {actionNotice ? (
          <div className="mp-notice mp-notice--success" role="status">
            <CheckCircle2 size={19} aria-hidden="true" />
            <span>{actionNotice}</span>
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

        <div className="admin-detail-grid">
          <div className="mp-stack">
            <section className="mp-panel mp-stack" aria-labelledby="admin-photos-title">
              <div>
                <h2 id="admin-photos-title">Photos of the old part</h2>
                <p className="muted">
                  Private to the student and ReLoop admins. Real photos only, shown unaltered.
                </p>
              </div>
              <PhotoGallery
                images={photos}
                title={`Old part photos for ${request.reference}`}
              />
            </section>

            <section className="mp-panel mp-stack" aria-labelledby="admin-old-part-title">
              <h2 id="admin-old-part-title">Old part details</h2>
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
                  <dd className="mp-prose">{request.oldPart.defects}</dd>
                </div>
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
                  <dt>Contact</dt>
                  <dd>
                    {request.contact.name} · {request.contact.email} · {request.contact.phone}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="mp-panel mp-stack" aria-labelledby="admin-value-title">
              <h2 id="admin-value-title">Target part &amp; value</h2>
              <dl className="mp-definition">
                <div className="mp-definition__row">
                  <dt>Target part</dt>
                  <dd>{request.partSlug.replace(/-/g, ' ')}</dd>
                </div>
                <div className="mp-definition__row">
                  <dt>Part price</dt>
                  <dd>{formatMoney(request.pricing.partPricePence)}</dd>
                </div>
                <div className="mp-definition__row">
                  <dt>Indicative estimate</dt>
                  <dd>
                    {formatMoney(request.estimatePence)}{' '}
                    <span className="muted">(indicative only)</span>
                  </dd>
                </div>
                <div className="mp-definition__row">
                  <dt>Assessed value</dt>
                  <dd>
                    {assessed !== null && assessed !== undefined ? (
                      <strong>{formatMoney(assessed)}</strong>
                    ) : request.status === 'rejected' ? (
                      'Not accepted'
                    ) : (
                      'Not assessed yet'
                    )}
                  </dd>
                </div>
                {valuation?.notes ? (
                  <div className="mp-definition__row">
                    <dt>Assessment notes</dt>
                    <dd className="mp-prose">{valuation.notes}</dd>
                  </div>
                ) : null}
                {valuation?.rejectionReason ? (
                  <div className="mp-definition__row">
                    <dt>Rejection reason</dt>
                    <dd className="mp-prose">{valuation.rejectionReason}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            {request.history.length > 0 ? (
              <section className="mp-panel mp-stack" aria-labelledby="admin-timeline-title">
                <h2 id="admin-timeline-title">Status history</h2>
                <StatusTimeline
                  entries={timelineFor(request)}
                  ariaLabel={`Exchange request ${request.reference} status history`}
                />
              </section>
            ) : null}
          </div>

          <aside className="mp-stack" aria-label="Assessment and payment">
            <section className="mp-panel mp-stack" aria-labelledby="admin-student-title">
              <h2 id="admin-student-title">Student</h2>
              <div className="seller-card">
                <span className="seller-card__avatar" aria-hidden="true">
                  {studentInitial}
                </span>
                <div className="seller-card__copy">
                  <strong>{studentName}</strong>
                  <span>
                    {request.student?.email ?? 'Email unavailable'} ·{' '}
                    {studentStatusLabel(request.student?.studentStatus)}
                  </span>
                </div>
              </div>
            </section>

            {request.status === 'under_review' ? (
              <>
                <section className="mp-panel mp-stack" aria-labelledby="admin-assess-title">
                  <div>
                    <h2 id="admin-assess-title">Assess trade-in value</h2>
                    <p className="muted">
                      Indicative estimate:{' '}
                      <strong>{formatMoney(request.estimatePence)}</strong>. Confirm the value you
                      are offering after checking the photos and old-part details.
                    </p>
                  </div>
                  <form className="mp-form" onSubmit={handleAssess} noValidate>
                    <ErrorSummary errors={assessErrors} />
                    <TextField
                      id="field-assessedValue"
                      name="assessedValue"
                      label="Assessed trade-in value (£)"
                      type="text"
                      inputMode="decimal"
                      error={assessErrorFor('assessedValuePence')}
                      hint="Between £0 and £2,000. A £0 offer is valid, for example for a part offered for spares."
                      autoComplete="off"
                      maxLength={12}
                      required
                    />
                    <TextAreaField
                      id="field-notes"
                      name="notes"
                      label="Assessment notes"
                      error={assessErrorFor('notes')}
                      hint="Optional. Shared with the student on their request page."
                      rows={3}
                      maxLength={1000}
                      optional
                    />
                    <div className="mp-actions">
                      <button type="submit" className="btn btn--primary" disabled={assessing}>
                        <CheckCircle2 size={18} aria-hidden="true" />
                        {assessing ? 'Approving value…' : 'Approve trade-in value'}
                      </button>
                    </div>
                  </form>
                </section>

                <section className="mp-panel mp-stack" aria-labelledby="admin-reject-title">
                  <div>
                    <h2 id="admin-reject-title">Reject this request</h2>
                    <p className="muted">
                      If the part isn&rsquo;t suitable, tell the student why. Rejected requests are
                      final and no payment is taken.
                    </p>
                  </div>
                  <form className="mp-form" onSubmit={handleRejectSubmit} noValidate>
                    <TextAreaField
                      id="field-rejectReason"
                      name="reason"
                      label="Reason for rejection"
                      value={rejectReason}
                      onChange={(event) => {
                        setRejectReason(event.target.value);
                        setRejectError(null);
                      }}
                      error={rejectError ?? undefined}
                      hint="At least 5 characters. The student will see this reason."
                      rows={3}
                      maxLength={500}
                      required
                    />
                    <div className="mp-actions">
                      <button type="submit" className="btn btn--danger" disabled={rejecting}>
                        <XCircle size={18} aria-hidden="true" />
                        {rejecting ? 'Rejecting…' : 'Reject request'}
                      </button>
                    </div>
                  </form>
                </section>
              </>
            ) : null}

            {request.status === 'rejected' ? (
              <section className="mp-panel mp-stack" aria-labelledby="admin-outcome-title">
                <h2 id="admin-outcome-title">Outcome</h2>
                <div className="mp-notice mp-notice--danger" role="status">
                  <XCircle size={19} aria-hidden="true" />
                  <div className="mp-stack mp-stack--tight">
                    <p>
                      <strong>Request rejected.</strong>
                    </p>
                    <p>{valuation?.rejectionReason ?? 'No reason was recorded.'}</p>
                  </div>
                </div>
              </section>
            ) : null}

            {request.status === 'approved' || request.status === 'completed' ? (
              <section className="mp-panel mp-stack" aria-labelledby="admin-payment-title">
                <h2 id="admin-payment-title">Payment &amp; handover</h2>
                <ExchangeSummary
                  pricing={request.pricing}
                  title="Confirmed breakdown"
                  note={
                    request.status === 'completed'
                      ? 'Exchange completed.'
                      : 'The student pays any outstanding balance before handover.'
                  }
                />
                <dl className="mp-definition">
                  <div className="mp-definition__row">
                    <dt>Payment</dt>
                    <dd>
                      <span className={`mp-badge ${paymentStatusTone(request.payment.status)}`}>
                        {paymentStatusLabel(request.payment.status)}
                      </span>{' '}
                      · {paymentProviderLabel(request.payment.provider)}
                    </dd>
                  </div>
                  {request.payment.paidAt ? (
                    <div className="mp-definition__row">
                      <dt>Paid on</dt>
                      <dd>{formatDateTime(request.payment.paidAt)}</dd>
                    </div>
                  ) : null}
                  <div className="mp-definition__row">
                    <dt>Handover</dt>
                    <dd>{fulfilmentLabel(request.fulfilment)}</dd>
                  </div>
                </dl>

                {request.status === 'completed' ? (
                  <div className="mp-notice mp-notice--success" role="status">
                    <CheckCircle2 size={19} aria-hidden="true" />
                    <span>This exchange is complete. No further action is needed.</span>
                  </div>
                ) : null}

                {request.status === 'approved' && request.payment.status !== 'paid' ? (
                  <>
                    {request.payment.status === 'pending' ? (
                      <div className="mp-notice mp-notice--info" role="status">
                        <Clock size={19} aria-hidden="true" />
                        <span>
                          A card payment is pending with the provider. Mark it paid only once the
                          payment has settled.
                        </span>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn--primary btn--lg"
                      onClick={() => {
                        setPaymentDialogError(null);
                        setActionNotice(null);
                        setPaymentDialog('paid');
                      }}
                    >
                      <Banknote size={18} aria-hidden="true" />
                      Mark as paid
                    </button>
                    <p className="mp-price-note">
                      <ShieldCheck size={15} aria-hidden="true" /> Only record the payment after you
                      have received {formatMoney(request.pricing.payablePence)} from the student.
                    </p>
                  </>
                ) : null}

                {request.status === 'approved' && request.payment.status === 'paid' ? (
                  <>
                    <button
                      type="button"
                      className="btn btn--primary btn--lg"
                      onClick={() => {
                        setPaymentDialogError(null);
                        setActionNotice(null);
                        setPaymentDialog('complete');
                      }}
                    >
                      <CheckCircle2 size={18} aria-hidden="true" />
                      Complete exchange
                    </button>
                    <p className="mp-price-note">
                      Complete only once the student has received the handover.
                    </p>
                  </>
                ) : null}
              </section>
            ) : null}

            {request.status === 'pending' ? (
              <section className="mp-panel mp-stack">
                <div className="mp-notice mp-notice--info" role="status">
                  <Clock size={19} aria-hidden="true" />
                  <span>Loading the assessment view will move this request into review.</span>
                </div>
                <button type="button" className="btn btn--outline" onClick={resource.retry}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Refresh request
                </button>
              </section>
            ) : null}

            <div className="mp-panel mp-panel--cream mp-stack">
              <h2>Need the review trail?</h2>
              <p className="muted">
                Every assessment, rejection, payment and completion writes an audit entry and
                notifies the student.
              </p>
              <Link to="/admin/trade-ins" className="btn btn--outline">
                Back to assessment queue
              </Link>
            </div>
          </aside>
        </div>
      </div>

      <ConfirmDialog
        open={rejectDialogOpen}
        title={`Reject exchange request ${request.reference}?`}
        description="The request will be closed as rejected, no payment will be taken, and the student will see your reason."
        confirmLabel="Reject request"
        cancelLabel="Keep reviewing"
        tone="danger"
        busy={rejecting}
        onConfirm={confirmReject}
        onCancel={() => {
          if (!rejecting) setRejectDialogOpen(false);
        }}
      />

      <ConfirmDialog
        open={paymentDialog !== null}
        title={
          paymentDialog === 'paid'
            ? `Mark ${request.reference} as paid?`
            : `Complete exchange request ${request.reference}?`
        }
        description={
          paymentDialog === 'paid'
            ? `This records ${formatMoney(request.pricing.payablePence)} as received from the student. Only do this once payment has been taken.`
            : 'This records the handover and closes the request. The student will be notified and no further payment action is needed.'
        }
        confirmLabel={paymentDialog === 'paid' ? 'Mark as paid' : 'Complete exchange'}
        cancelLabel="Cancel"
        tone="primary"
        busy={paymentBusy}
        onConfirm={handlePaymentAction}
        onCancel={() => {
          if (!paymentBusy) {
            setPaymentDialog(null);
            setPaymentDialogError(null);
          }
        }}
      >
        {paymentDialogError ? (
          <p className="field__error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{paymentDialogError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

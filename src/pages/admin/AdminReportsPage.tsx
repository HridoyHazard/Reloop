import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, Flag, RefreshCw } from 'lucide-react';
import { reportResolutionSchema } from '../../../shared/parts-validation.js';
import type { Report, ReportStatus } from '../../types';
import {
  listAdminReports,
  resolveAdminReport,
} from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import { formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import {
  listingStatusLabel,
  listingStatusTone,
  reportReasonLabel,
} from '../../lib/market';
import { useResource } from '../../lib/useResource';
import { TextAreaField } from '../../components/Field';
import { EmptyState } from '../../components/parts/EmptyState';

const REPORT_STATUSES: ReportStatus[] = ['open', 'actioned', 'dismissed'];

const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'Open',
  actioned: 'Actioned',
  dismissed: 'Dismissed',
};

const REPORT_STATUS_TONES: Record<ReportStatus, string> = {
  open: 'mp-badge--warning',
  actioned: 'mp-badge--success',
  dismissed: 'mp-badge--neutral',
};

function reportStatusLabel(status: ReportStatus | string): string {
  return REPORT_STATUS_LABELS[status as ReportStatus] ?? status;
}

function reportStatusTone(status: ReportStatus | string): string {
  return REPORT_STATUS_TONES[status as ReportStatus] ?? 'mp-badge--neutral';
}

interface ReportCardProps {
  report: Report;
  onResolved: (report: Report) => void;
  onReload: () => void;
}

function ReportCard({ report, onResolved, onReload }: ReportCardProps) {
  const [note, setNote] = useState('');
  const [removeListing, setRemoveListing] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const target = report.target;
  const targetIsListing = report.targetType === 'listing';
  const targetRemoved = Boolean(target && target.status === 'removed');
  const canRemoveListing = targetIsListing && Boolean(target) && !targetRemoved;
  const targetVisible =
    target &&
    (target.status === 'active' || target.status === 'reserved' || target.status === 'sold');

  function submit(resolution: 'actioned' | 'dismissed') {
    const shouldRemove = resolution === 'actioned' && removeListing && canRemoveListing;
    const parsed = reportResolutionSchema.safeParse({
      resolution,
      note,
      removeListing: shouldRemove,
    });
    if (!parsed.success) {
      setNoteError(
        parsed.error.issues[0]?.message ?? 'Add a short note explaining the outcome',
      );
      return;
    }
    setNoteError(null);
    setActionError(null);
    setBusy(true);
    resolveAdminReport(report.id, {
      resolution,
      note: parsed.data.note,
      removeListing: parsed.data.removeListing,
    })
      .then((updated) => {
        onResolved(updated);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError) {
          if (error.status === 409 || error.status === 404) {
            setActionError(error.message);
            onReload();
            return;
          }
          setActionError(error.message);
          return;
        }
        setActionError('We could not resolve this report. Check your connection and try again.');
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <article className="dash__panel" aria-labelledby={`report-${report.id}-title`}>
      <div className="dash__section-head">
        <div>
          <p className="eyebrow">
            Report {report.id.slice(0, 8)} <span aria-hidden="true">·</span>{' '}
            {formatDateTime(report.createdAt)}
          </p>
          <h2 id={`report-${report.id}-title`}>
            {target
              ? `Reported listing: ${target.title}`
              : targetIsListing
                ? 'Reported listing (no longer exists)'
                : 'Reported user'}
          </h2>
        </div>
        <span className={`mp-badge ${reportStatusTone(report.status)}`}>
          {reportStatusLabel(report.status)}
        </span>
      </div>

      <div className="mp-stack">
        <dl className="mp-definition">
          <div className="mp-definition__row">
            <dt>Reason</dt>
            <dd>{reportReasonLabel(report.reason)}</dd>
          </div>
          <div className="mp-definition__row">
            <dt>Details</dt>
            <dd className="mp-prose">{report.details}</dd>
          </div>
          <div className="mp-definition__row">
            <dt>Reporter</dt>
            <dd>
              {report.reporter
                ? `${report.reporter.displayName} (${report.reporter.email})`
                : report.reporterId}
            </dd>
          </div>
          <div className="mp-definition__row">
            <dt>Target</dt>
            <dd>
              {target ? (
                <>
                  {targetVisible ? (
                    <Link to={`/market/${encodeURIComponent(target.id)}`}>{target.title}</Link>
                  ) : (
                    target.title
                  )}{' '}
                  · {formatMoney(target.pricePence)} ·{' '}
                  <span className={`mp-badge ${listingStatusTone(target.status)}`}>
                    {listingStatusLabel(target.status)}
                  </span>
                </>
              ) : (
                'The reported record is no longer available.'
              )}
            </dd>
          </div>
          {report.status !== 'open' ? (
            <>
              <div className="mp-definition__row">
                <dt>Resolution</dt>
                <dd className="mp-prose">{report.resolution ?? 'No note recorded.'}</dd>
              </div>
              <div className="mp-definition__row">
                <dt>Resolved</dt>
                <dd>{formatDateTime(report.resolvedAt)}</dd>
              </div>
            </>
          ) : null}
        </dl>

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

        {report.status === 'open' ? (
          <form
            className="mp-form"
            onSubmit={(event) => {
              event.preventDefault();
            }}
            noValidate
          >
            <TextAreaField
              id={`report-note-${report.id}`}
              label="Resolution note"
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setNoteError(null);
              }}
              error={noteError ?? undefined}
              hint="At least 3 characters. Stored on the report and in the audit log."
              rows={3}
              maxLength={500}
              required
            />

            {targetIsListing ? (
              canRemoveListing ? (
                <label className="mp-check">
                  <input
                    type="checkbox"
                    checked={removeListing}
                    onChange={(event) => setRemoveListing(event.target.checked)}
                  />
                  <span>Also remove the reported listing from the marketplace</span>
                </label>
              ) : (
                <p className="muted">
                  {targetRemoved
                    ? 'This listing has already been removed from the marketplace.'
                    : 'The reported listing no longer exists.'}
                </p>
              )
            ) : null}

            <div className="mp-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => submit('actioned')}
                disabled={busy}
              >
                <CheckCircle2 size={17} aria-hidden="true" />
                {busy ? 'Resolving…' : 'Mark actioned'}
              </button>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => submit('dismissed')}
                disabled={busy}
              >
                Dismiss report
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </article>
  );
}

export function AdminReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status');
  const status =
    rawStatus === 'all'
      ? 'all'
      : REPORT_STATUSES.includes(rawStatus as ReportStatus)
        ? (rawStatus as ReportStatus)
        : 'open';

  const resource = useResource<Report[]>(
    `admin-reports|${status}`,
    () => listAdminReports(status === 'all' ? undefined : status),
    "We couldn't load reports. Check your connection and try again.",
  );
  const reports = resource.data;

  const [notice, setNotice] = useState<string | null>(null);

  function changeStatus(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('status', value);
    else next.delete('status');
    setSearchParams(next, { replace: true });
  }

  function handleResolved(updated: Report) {
    resource.setData((previous) => {
      if (!previous) return previous;
      if (status === 'open' && updated.status !== 'open') {
        return previous.filter((report) => report.id !== updated.id);
      }
      return previous.map((report) => (report.id === updated.id ? updated : report));
    });
    setNotice(`Report ${updated.id.slice(0, 8)} resolved as ${updated.status}.`);
  }

  return (
    <>
      <section className="dash__panel" aria-labelledby="admin-reports-title">
        <div className="dash__section-head">
          <h2 id="admin-reports-title">Reports queue</h2>
          <label className="filter-bar__group market-toolbar__sort">
            <span className="filter-bar__label">Filter by status</span>
            <select
              className="mp-select"
              aria-label="Filter reports by status"
              value={status}
              onChange={(event) => changeStatus(event.target.value)}
            >
              <option value="open">Open</option>
              <option value="actioned">Actioned</option>
              <option value="dismissed">Dismissed</option>
              <option value="all">All reports</option>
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

          {resource.loading ? (
            <p className="muted" role="status" aria-busy="true">
              Loading reports…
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

          {reports && reports.length === 0 ? (
            <EmptyState
              icon={Flag}
              title={status === 'open' ? 'No open reports' : 'No reports in this view'}
              description={
                status === 'open'
                  ? 'When buyers report a misleading or prohibited listing it will appear here for a moderation decision.'
                  : 'Try another status filter to see the rest of the reports queue.'
              }
              action={
                status !== 'all' ? (
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => changeStatus('all')}
                  >
                    Show all reports
                  </button>
                ) : (
                  <Link to="/admin" className="btn btn--outline">
                    Admin overview
                  </Link>
                )
              }
            />
          ) : null}

          {reports && reports.length > 0 ? (
            <div className="mp-stack">
              {reports.map((report) => (
                <ReportCard
                  key={report.id}
                  report={report}
                  onResolved={handleResolved}
                  onReload={resource.retry}
                />
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}

import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Bookmark,
  BookmarkPlus,
  Check,
  CheckCircle2,
  CircleAlert,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  SAVED_SEARCH_LIMIT,
  cleanSavedSearchFilters,
  hasSavedSearchFilters,
} from '../../../shared/saved-searches.js';
import { ApiError } from '../../lib/api';
import {
  createSavedSearch,
  deleteSavedSearch,
  listSavedSearches,
} from '../../lib/api-market';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/api-account';
import { useAuth } from '../../lib/auth';
import { formatDateTime } from '../../lib/dates';
import { savedSearchHref } from '../../lib/market';
import type {
  NotificationItem,
  SavedSearch,
  SavedSearchFilters,
} from '../../types';

const INITIAL_ALERTS_SHOWN = 5;

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'validation_error' && error.details.length > 0) {
      return error.details[0].message;
    }
    return error.message;
  }
  return "We couldn't save this search. Please try again.";
}

function notificationLinkLabel(notification: NotificationItem): string {
  return notification.type === 'saved_search_match' ? 'View part' : 'View details';
}

interface SavedSearchPanelProps {
  filters: SavedSearchFilters;
  /** Path (with current filters) to return to after signing in. */
  loginNext: string;
}

/**
 * Saved searches + in-app price alerts on the used-parts browse page.
 *
 * Signed-out visitors see a sign-in prompt that returns them to their current
 * filters. Signed-in buyers can save the current filter set and manage the
 * alerts generated when a new listing matches one of those saved searches.
 */
export function SavedSearchPanel({ filters, loginNext }: SavedSearchPanelProps) {
  const { user } = useAuth();
  const headingId = useId();

  if (!user) {
    return (
      <section className="saved-search-panel" aria-labelledby={headingId}>
        <div className="saved-search-panel__head">
          <div>
            <p className="eyebrow">Price alerts</p>
            <h2 id={headingId}>Save your search and get alerted</h2>
            <p className="muted">
              Sign in to save these filters. When a matching part is listed, an alert appears
              in your account and on this page.
            </p>
          </div>
          <Link
            to={`/login?next=${encodeURIComponent(loginNext)}`}
            className="btn btn--outline"
          >
            Sign in to save
          </Link>
        </div>
      </section>
    );
  }

  return <SignedInSavedSearchPanel key={user.id} filters={filters} />;
}

function SignedInSavedSearchPanel({ filters }: { filters: SavedSearchFilters }) {
  const headingId = useId();
  const saveHintId = useId();

  const [savedSearches, setSavedSearches] = useState<SavedSearch[] | null>(null);
  const [savedLoadError, setSavedLoadError] = useState<string | null>(null);
  const [savedAttempt, setSavedAttempt] = useState(0);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savedActionError, setSavedActionError] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[] | null>(null);
  const [alertsLoadError, setAlertsLoadError] = useState<string | null>(null);
  const [alertsActionError, setAlertsActionError] = useState<string | null>(null);
  const [alertsAttempt, setAlertsAttempt] = useState(0);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  useEffect(() => {
    let active = true;
    listSavedSearches()
      .then((list) => {
        if (active) {
          setSavedSearches(list);
          setSavedLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSavedSearches([]);
        setSavedLoadError(
          errorMessage(error, "We couldn't load your saved searches. Please try again."),
        );
      });
    return () => {
      active = false;
    };
  }, [savedAttempt]);

  useEffect(() => {
    let active = true;
    listNotifications('saved_search_match')
      .then((list) => {
        if (active) {
          setNotifications(list.filter((item) => item.type === 'saved_search_match'));
          setAlertsLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setNotifications([]);
        setAlertsLoadError(errorMessage(error, "We couldn't load your price alerts. Please try again."));
      });
    return () => {
      active = false;
    };
  }, [alertsAttempt]);

  const cleanedFilters = cleanSavedSearchFilters(
    filters as unknown as Record<string, unknown>,
  ) as SavedSearchFilters;
  const canSave = hasSavedSearchFilters(cleanedFilters);

  function retrySavedSearches() {
    setSavedSearches(null);
    setSavedLoadError(null);
    setSavedAttempt((value) => value + 1);
  }

  function retryAlerts() {
    setNotifications(null);
    setAlertsLoadError(null);
    setAlertsAttempt((value) => value + 1);
  }

  async function onSaveSearch() {
    setSaveError(null);
    setSaveStatus(null);
    if (!canSave) {
      setSaveError('Choose at least one filter to save.');
      return;
    }
    setSaveBusy(true);
    try {
      const saved = await createSavedSearch(cleanedFilters);
      setSavedSearches((previous) => [saved, ...(previous ?? []).filter((item) => item.id !== saved.id)]);
      setSaveStatus(`Saved search: ${saved.summary}. We'll alert you when a matching part is listed.`);
    } catch (error) {
      setSaveError(saveErrorMessage(error));
    } finally {
      setSaveBusy(false);
    }
  }

  async function onDeleteSearch(search: SavedSearch) {
    setDeletingId(search.id);
    setSavedActionError(null);
    setSaveStatus(null);
    try {
      await deleteSavedSearch(search.id);
      setSavedSearches((previous) => (previous ?? []).filter((item) => item.id !== search.id));
      setSaveStatus('Saved search removed.');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setSavedSearches((previous) => (previous ?? []).filter((item) => item.id !== search.id));
      }
      setSavedActionError(
        errorMessage(error, "We couldn't remove that saved search. Please try again."),
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function onMarkRead(notification: NotificationItem) {
    setMarkingId(notification.id);
    setAlertsActionError(null);
    try {
      const updated = await markNotificationRead(notification.id);
      setNotifications((previous) =>
        (previous ?? []).map((item) => (item.id === notification.id ? updated : item)),
      );
    } catch (error) {
      setAlertsActionError(
        errorMessage(error, "We couldn't update that alert. Please try again."),
      );
    } finally {
      setMarkingId(null);
    }
  }

  async function onMarkAllRead() {
    setMarkingAll(true);
    setAlertsActionError(null);
    try {
      await markAllNotificationsRead('saved_search_match');
      const readAt = new Date().toISOString();
      setNotifications((previous) =>
        (previous ?? []).map((item) => (item.readAt ? item : { ...item, readAt })),
      );
    } catch (error) {
      setAlertsActionError(
        errorMessage(error, "We couldn't mark your alerts as read. Please try again."),
      );
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadCount = (notifications ?? []).filter((item) => !item.readAt).length;
  const visibleAlerts = showAllAlerts
    ? (notifications ?? [])
    : (notifications ?? []).slice(0, INITIAL_ALERTS_SHOWN);
  const hasPanelContent = Boolean(
    savedLoadError ||
      alertsLoadError ||
      savedActionError ||
      alertsActionError ||
      savedSearches === null ||
      notifications === null ||
      (savedSearches && savedSearches.length > 0) ||
      (notifications && notifications.length > 0),
  );

  return (
    <section className="saved-search-panel" aria-labelledby={headingId}>
      <div className="saved-search-panel__head">
        <div>
          <p className="eyebrow">Price alerts</p>
          <h2 id={headingId}>Saved searches &amp; price alerts</h2>
          <p className="muted">
            Save the filters above and we&apos;ll alert you in-app when a new listing matches.
            You can keep up to {SAVED_SEARCH_LIMIT} saved searches.
          </p>
        </div>
        <div className="saved-search-panel__save">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void onSaveSearch()}
            disabled={saveBusy || !canSave}
            aria-describedby={canSave ? undefined : saveHintId}
          >
            <BookmarkPlus size={18} aria-hidden="true" />
            {saveBusy ? 'Saving…' : 'Save this search'}
          </button>
          {!canSave ? (
            <p id={saveHintId} className="saved-search-panel__hint">
              Choose at least one filter to save this search.
            </p>
          ) : null}
        </div>
      </div>

      {saveStatus ? (
        <p className="mp-notice mp-notice--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{saveStatus}</span>
        </p>
      ) : null}
      {saveError ? (
        <p className="mp-notice mp-notice--danger" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{saveError}</span>
        </p>
      ) : null}

      {!hasPanelContent ? (
        <p className="saved-search-panel__quiet">
          <Bell size={16} aria-hidden="true" />
          <span>
            No saved searches yet. Save a filter above to start. No alerts yet — matching listings
            will appear here as price alerts.
          </span>
        </p>
      ) : (
      <div className="saved-search-panel__grid">
        <div className="saved-search-panel__column">
          <h3 className="saved-search-panel__subhead">
            <Bookmark size={18} aria-hidden="true" />
            Saved searches
          </h3>

          {savedLoadError ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>{savedLoadError}</p>
                <button
                  type="button"
                  className="inline-alert__action"
                  onClick={retrySavedSearches}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {savedActionError ? (
            <p className="mp-notice mp-notice--danger" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              <span>{savedActionError}</span>
            </p>
          ) : null}

          {savedSearches === null ? (
            <p className="muted" role="status">
              Loading saved searches…
            </p>
          ) : savedLoadError ? null : savedSearches.length === 0 ? (
            <p className="saved-search-panel__empty">
              No saved searches yet. Set one or more filters above, then choose{' '}
              <strong>Save this search</strong>.
            </p>
          ) : (
            <ul className="saved-list">
              {savedSearches.map((search) => (
                <li key={search.id} className="saved-list__item">
                  <div className="saved-list__copy">
                    <p className="saved-list__summary">{search.summary}</p>
                    <p className="saved-list__meta">
                      Saved <time dateTime={search.createdAt}>{formatDateTime(search.createdAt)}</time>
                    </p>
                  </div>
                  <div className="saved-list__actions">
                    <Link
                      to={savedSearchHref(search.filters)}
                      className="btn btn--outline btn--sm"
                      aria-label={`View matches for ${search.summary}`}
                    >
                      View matches
                    </Link>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm saved-list__delete"
                      onClick={() => void onDeleteSearch(search)}
                      disabled={deletingId === search.id}
                      aria-label={`Delete saved search: ${search.summary}`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      {deletingId === search.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="saved-search-panel__column">
          <div className="saved-search-panel__alerts-head">
            <h3 className="saved-search-panel__subhead">
              <BellRing size={18} aria-hidden="true" />
              Price alerts
            </h3>
            {notifications && notifications.length > 0 ? (
              <p className="saved-search-panel__unread" aria-live="polite">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            ) : null}
          </div>

          {notifications && unreadCount > 0 ? (
            <button
              type="button"
              className="btn btn--outline btn--sm saved-search-panel__read-all"
              onClick={() => void onMarkAllRead()}
              disabled={markingAll}
            >
              <Check size={16} aria-hidden="true" />
              {markingAll ? 'Marking all…' : 'Mark all as read'}
            </button>
          ) : null}

          {alertsLoadError ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>{alertsLoadError}</p>
                <button
                  type="button"
                  className="inline-alert__action"
                  onClick={retryAlerts}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {alertsActionError ? (
            <p className="mp-notice mp-notice--danger" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              <span>{alertsActionError}</span>
            </p>
          ) : null}

          {notifications === null ? (
            <p className="muted" role="status">
              Loading price alerts…
            </p>
          ) : alertsLoadError ? null : notifications.length === 0 ? (
            <p className="saved-search-panel__empty">
              <Bell size={16} aria-hidden="true" /> No alerts yet. Save a search and we&apos;ll let
              you know when a matching part goes live.
            </p>
          ) : (
            <>
              <ul className="alerts-list">
                {visibleAlerts.map((notification) => {
                  const unread = !notification.readAt;
                  return (
                    <li
                      key={notification.id}
                      className={`alerts-list__item${unread ? ' alerts-list__item--unread' : ''}`}
                    >
                      <div className="alerts-list__copy">
                        <p className="alerts-list__title">
                          {notification.title}
                          {unread ? <span className="mp-badge mp-badge--lime">New</span> : null}
                        </p>
                        <p className="alerts-list__body">{notification.body}</p>
                        <p className="alerts-list__meta">
                          <time dateTime={notification.createdAt}>
                            {formatDateTime(notification.createdAt)}
                          </time>
                          {notification.link ? (
                            <>
                              {' · '}
                              <Link
                                to={notification.link}
                                className="alerts-list__link"
                                aria-label={`${notificationLinkLabel(notification)}: ${notification.title}`}
                              >
                                {notificationLinkLabel(notification)}
                              </Link>
                            </>
                          ) : null}
                        </p>
                      </div>
                      {unread ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm alerts-list__read"
                          onClick={() => void onMarkRead(notification)}
                          disabled={markingId === notification.id}
                          aria-label={`Mark "${notification.title}" as read`}
                        >
                          <Check size={15} aria-hidden="true" />
                          {markingId === notification.id ? 'Marking…' : 'Mark as read'}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {notifications.length > INITIAL_ALERTS_SHOWN ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setShowAllAlerts((value) => !value)}
                >
                  {showAllAlerts
                    ? 'Show fewer alerts'
                    : `Show all ${notifications.length} alerts`}
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
      )}
    </section>
  );
}

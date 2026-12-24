import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Bell, CheckCircle2, CircleAlert, RefreshCw } from 'lucide-react';
import type { NotificationItem } from '../../types';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import type { AccountLayoutContext } from '../../lib/dashboard';
import { formatDateTime } from '../../lib/dates';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';

export function AccountNotificationsPage() {
  const context = useOutletContext<AccountLayoutContext | undefined>();
  const resource = useResource<NotificationItem[]>(
    'account-notifications',
    listNotifications,
    "We couldn't load your notifications. Check your connection and try again.",
  );
  const notifications = resource.data;

  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const unreadCount = (notifications ?? []).filter((item) => !item.readAt).length;

  function markRead(id: string, showBusy = true) {
    if (showBusy) {
      setBusyId(id);
      setActionError(null);
    }
    return markNotificationRead(id)
      .then((updated) => {
        resource.setData((previous) =>
          previous
            ? previous.map((item) => (item.id === updated.id ? updated : item))
            : previous,
        );
        context?.refresh();
      })
      .catch((error: unknown) => {
        if (showBusy) {
          if (error instanceof ApiError && error.status === 404) {
            setActionError(error.message);
            resource.retry();
            return;
          }
          setActionError(
            error instanceof ApiError
              ? error.message
              : 'We could not mark that notification as read. Check your connection and try again.',
          );
        }
      })
      .finally(() => {
        if (showBusy) setBusyId(null);
      });
  }

  function markAllRead() {
    setMarkingAll(true);
    setActionError(null);
    markAllNotificationsRead()
      .then(() => {
        const at = new Date().toISOString();
        resource.setData((previous) =>
          previous
            ? previous.map((item) => (item.readAt ? item : { ...item, readAt: at }))
            : previous,
        );
        context?.refresh();
      })
      .catch((error: unknown) => {
        setActionError(
          error instanceof ApiError
            ? error.message
            : 'We could not mark all notifications as read. Check your connection and try again.',
        );
      })
      .finally(() => {
        setMarkingAll(false);
      });
  }

  return (
    <section className="dash__panel" aria-labelledby="account-notifications-title">
      <div className="dash__section-head">
        <div>
          <h2 id="account-notifications-title">Your notifications</h2>
          {notifications ? (
            <p className="muted" aria-live="polite">
              {unreadCount === 0
                ? 'All caught up'
                : `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`}
            </p>
          ) : null}
        </div>
        {unreadCount > 0 ? (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={markAllRead}
            disabled={markingAll || busyId !== null}
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            {markingAll ? 'Marking all as read…' : 'Mark all as read'}
          </button>
        ) : null}
      </div>

      <div className="mp-stack">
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
            Loading notifications…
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

        {notifications && notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="Updates about your exchanges, listings, saved-search matches and orders will appear here."
            action={
              <Link to="/account" className="btn btn--outline">
                Account overview
              </Link>
            }
          />
        ) : null}

        {notifications && notifications.length > 0 ? (
          <div className="dash__list">
            {notifications.map((notification) => {
              const unread = !notification.readAt;
              return (
                <article
                  key={notification.id}
                  className={`dash__notification${unread ? ' dash__notification--unread' : ''}`}
                >
                  <span className="dash__notification-dot" aria-hidden="true" />
                  <div className="dash__row-main">
                    <strong>
                      {notification.title}
                      {unread ? <span className="visually-hidden"> (unread)</span> : null}
                    </strong>
                    <span>{notification.body}</span>
                    <span>{formatDateTime(notification.createdAt)}</span>
                  </div>
                  <div className="dash__row-actions">
                    {notification.link ? (
                      <Link
                        to={notification.link}
                        className="dash__link"
                        onClick={() => {
                          if (unread) void markRead(notification.id, false);
                        }}
                      >
                        Open
                      </Link>
                    ) : null}
                    {unread ? (
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        aria-label={`Mark "${notification.title}" as read`}
                        onClick={() => markRead(notification.id)}
                        disabled={busyId !== null}
                      >
                        {busyId === notification.id ? 'Marking…' : 'Mark as read'}
                      </button>
                    ) : (
                      <span className="muted">Read</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}

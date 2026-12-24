import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, RefreshCw, Search, Users } from 'lucide-react';
import type { AdminUser } from '../../types';
import {
  listAdminUsers,
  restoreAdminUser,
  suspendAdminUser,
} from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import { formatDateOnly } from '../../lib/dates';
import { useResource } from '../../lib/useResource';
import { EmptyState } from '../../components/parts/EmptyState';
import { ConfirmDialog } from '../../components/parts/ConfirmDialog';

const STATUS_OPTIONS = ['active', 'suspended'];

function studentStatusLabel(status: string): string {
  if (status === 'verified') return 'Student verified';
  if (status === 'pending-id-check') return 'ID check pending';
  if (status === 'not-student') return 'Not a student';
  return status;
}

interface DialogState {
  type: 'suspend' | 'restore';
  user: AdminUser;
}

export function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status') ?? '';
  const status = STATUS_OPTIONS.includes(rawStatus) ? rawStatus : '';
  const q = (searchParams.get('q') ?? '').trim().slice(0, 100);

  const resource = useResource<AdminUser[]>(
    `admin-users|${status}|${q}`,
    () => listAdminUsers({ status: status || undefined, q: q || undefined }),
    "We couldn't load accounts. Check your connection and try again.",
  );
  const users = resource.data;

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function applyParams(changes: { status?: string; q?: string }) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next, { replace: true });
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = String(data.get('q') ?? '')
      .trim()
      .slice(0, 100);
    applyParams({ q: value });
  }

  function clearFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  function openDialog(next: DialogState) {
    setDialog(next);
    setDialogError(null);
    setNotice(null);
    setActionError(null);
  }

  function handleConfirm() {
    if (!dialog) return;
    const target = dialog.user;
    const action = dialog.type === 'suspend' ? suspendAdminUser(target.id) : restoreAdminUser(target.id);
    setBusy(true);
    setDialogError(null);
    action
      .then((updated) => {
        resource.setData((previous) =>
          previous
            ? previous.map((user) => (user.id === updated.id ? updated : user))
            : previous,
        );
        setDialog(null);
        setActionError(null);
        setNotice(
          dialog.type === 'suspend'
            ? `Account ${updated.email} suspended. They have been signed out and cannot sign in.`
            : `Account ${updated.email} restored. They can sign in again.`,
        );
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
        setDialogError('We could not update this account. Check your connection and try again.');
      })
      .finally(() => {
        setBusy(false);
      });
  }

  const hasFilters = Boolean(status || q);

  return (
    <>
      <section className="dash__panel" aria-labelledby="admin-users-title">
        <div className="dash__section-head">
          <h2 id="admin-users-title">Accounts</h2>
        </div>

        <div className="market-filter">
          <form className="market-filter__search" role="search" onSubmit={handleSearch}>
            <label className="filter-bar__label" htmlFor="admin-user-q">
              Search accounts
            </label>
            <div className="market-filter__search-row">
              <input
                key={q}
                id="admin-user-q"
                name="q"
                type="search"
                className="mp-input"
                placeholder="Name or email"
                maxLength={100}
                defaultValue={q}
              />
              <button type="submit" className="btn btn--primary btn--sm">
                <Search size={16} aria-hidden="true" />
                Search
              </button>
            </div>
          </form>

          <div className="filter-bar__row">
            <label className="filter-bar__group">
              <span className="filter-bar__label">Status</span>
              <select
                className="mp-select"
                aria-label="Filter accounts by status"
                value={status}
                onChange={(event) => applyParams({ status: event.target.value })}
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </label>
          </div>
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
              Loading accounts…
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

          {users && users.length === 0 ? (
            <EmptyState
              icon={Users}
              title={hasFilters ? 'No accounts match those filters' : 'No accounts yet'}
              description={
                hasFilters
                  ? 'Try another name, email or status filter to find the account.'
                  : 'Accounts are created when students register on the site.'
              }
              action={
                hasFilters ? (
                  <button type="button" className="btn btn--outline" onClick={clearFilters}>
                    Clear filters
                  </button>
                ) : (
                  <Link to="/admin" className="btn btn--outline">
                    Admin overview
                  </Link>
                )
              }
            />
          ) : null}

          {users && users.length > 0 ? (
            <div className="mp-table-wrap">
              <table className="mp-table">
                <caption className="visually-hidden">Registered accounts</caption>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Student</th>
                    <th scope="col">Joined</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <strong>{user.displayName}</strong>
                      </td>
                      <td>{user.email}</td>
                      <td>{user.role === 'admin' ? 'Admin' : 'Student'}</td>
                      <td>
                        <span
                          className={`mp-badge ${
                            user.status === 'suspended' ? 'mp-badge--danger' : 'mp-badge--success'
                          }`}
                        >
                          {user.status === 'suspended' ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td>{studentStatusLabel(user.studentStatus)}</td>
                      <td>{formatDateOnly(user.createdAt)}</td>
                      <td>
                        <div className="mp-table__actions">
                          {user.role === 'admin' ? (
                            <span className="muted">Protected</span>
                          ) : user.status === 'suspended' ? (
                            <button
                              type="button"
                              className="btn btn--outline btn--sm"
                              onClick={() => openDialog({ type: 'restore', user })}
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--outline btn--sm"
                              onClick={() => openDialog({ type: 'suspend', user })}
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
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
            ? dialog.type === 'suspend'
              ? `Suspend ${dialog.user.displayName}?`
              : `Restore ${dialog.user.displayName}?`
            : 'Account status'
        }
        description={
          dialog?.type === 'suspend'
            ? 'They will be signed out immediately and unable to sign in, buy, sell or submit trade-ins until you restore the account.'
            : 'They will be able to sign in and use the marketplace again.'
        }
        confirmLabel={dialog?.type === 'suspend' ? 'Suspend account' : 'Restore account'}
        cancelLabel="Cancel"
        tone={dialog?.type === 'suspend' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={handleConfirm}
        onCancel={() => {
          if (!busy) {
            setDialog(null);
            setDialogError(null);
          }
        }}
      >
        {dialogError ? (
          <p className="field__error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{dialogError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

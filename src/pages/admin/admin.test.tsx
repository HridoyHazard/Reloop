// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminTradeInsPage } from './AdminTradeInsPage';
import { AdminTradeInPage } from './AdminTradeInPage';
import { AdminListingsPage } from './AdminListingsPage';
import { AdminReportsPage } from './AdminReportsPage';
import { AdminOrdersPage } from './AdminOrdersPage';
import { AdminUsersPage } from './AdminUsersPage';
import {
  assessTradeIn,
  completeTradeIn,
  getAdminTradeIn,
  listAdminAudit,
  listAdminListings,
  listAdminOrders,
  listAdminReports,
  listAdminTradeIns,
  listAdminUsers,
  markAdminOrderPaid,
  markTradeInPaid,
  openAdminTradeIn,
  rejectTradeIn,
  removeAdminListing,
  resolveAdminReport,
  restoreAdminListing,
  restoreAdminUser,
  suspendAdminUser,
} from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import type { Order } from '../../types';
import { makeListing, makeOrder } from '../market/test-fixtures';
import { makeAdminReport, makeAdminTradeIn, makeAdminUser } from './test-fixtures';

vi.mock('../../lib/api-account', () => ({
  getAccountSummary: vi.fn(),
  getAccountPayments: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  listAdminTradeIns: vi.fn(),
  getAdminTradeIn: vi.fn(),
  openAdminTradeIn: vi.fn(),
  assessTradeIn: vi.fn(),
  rejectTradeIn: vi.fn(),
  completeTradeIn: vi.fn(),
  markTradeInPaid: vi.fn(),
  listAdminListings: vi.fn(),
  removeAdminListing: vi.fn(),
  restoreAdminListing: vi.fn(),
  listAdminReports: vi.fn(),
  resolveAdminReport: vi.fn(),
  listAdminOrders: vi.fn(),
  markAdminOrderPaid: vi.fn(),
  listAdminAudit: vi.fn(),
  listAdminUsers: vi.fn(),
  suspendAdminUser: vi.fn(),
  restoreAdminUser: vi.fn(),
}));

const mockedListAdminTradeIns = vi.mocked(listAdminTradeIns);
const mockedGetAdminTradeIn = vi.mocked(getAdminTradeIn);
const mockedOpenAdminTradeIn = vi.mocked(openAdminTradeIn);
const mockedAssessTradeIn = vi.mocked(assessTradeIn);
const mockedRejectTradeIn = vi.mocked(rejectTradeIn);
const mockedMarkTradeInPaid = vi.mocked(markTradeInPaid);
const mockedCompleteTradeIn = vi.mocked(completeTradeIn);
const mockedListAdminListings = vi.mocked(listAdminListings);
const mockedRemoveAdminListing = vi.mocked(removeAdminListing);
const mockedRestoreAdminListing = vi.mocked(restoreAdminListing);
const mockedListAdminReports = vi.mocked(listAdminReports);
const mockedResolveAdminReport = vi.mocked(resolveAdminReport);
const mockedListAdminOrders = vi.mocked(listAdminOrders);
const mockedMarkAdminOrderPaid = vi.mocked(markAdminOrderPaid);
const mockedListAdminAudit = vi.mocked(listAdminAudit);
const mockedListAdminUsers = vi.mocked(listAdminUsers);
const mockedSuspendAdminUser = vi.mocked(suspendAdminUser);
const mockedRestoreAdminUser = vi.mocked(restoreAdminUser);

const NOW = '2026-12-24T12:00:00.000Z';

function renderAdmin(path = '/admin') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="trade-ins" element={<AdminTradeInsPage />} />
          <Route path="listings" element={<AdminListingsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="users" element={<AdminUsersPage />} />
        </Route>
        <Route
          path="/admin/trade-ins/:id"
          element={
            <AdminLayout active="trade-ins">
              <AdminTradeInPage />
            </AdminLayout>
          }
        />
        <Route path="/account" element={<p>Account dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedListAdminTradeIns.mockResolvedValue([]);
  mockedGetAdminTradeIn.mockResolvedValue(makeAdminTradeIn());
  mockedListAdminListings.mockResolvedValue([]);
  mockedListAdminReports.mockResolvedValue([]);
  mockedListAdminOrders.mockResolvedValue([]);
  mockedListAdminAudit.mockResolvedValue([]);
  mockedListAdminUsers.mockResolvedValue([]);
  mockedRemoveAdminListing.mockResolvedValue(undefined);
  mockedRestoreAdminListing.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminOverviewPage and AdminLayout', () => {
  it('shows tabs, counts and the queues that need attention', async () => {
    mockedListAdminTradeIns.mockResolvedValue([
      makeAdminTradeIn({ status: 'pending' }),
      makeAdminTradeIn({ id: 't-2', reference: 'EX-2222BBBB', status: 'approved' }),
    ]);
    mockedListAdminReports.mockResolvedValue([makeAdminReport()]);
    mockedListAdminListings.mockResolvedValue([
      makeListing(),
      makeListing({ id: 'l-removed', status: 'removed', title: 'Removed part' }),
    ]);
    mockedListAdminOrders.mockResolvedValue([
      makeOrder({
        status: 'pending_payment',
        buyer: { id: 'u-buyer', displayName: 'Alex Buyer', email: 'buyer@ucl.ac.uk' },
        seller: { id: 'u-seller', displayName: 'Sam Seller', email: 'seller@ucl.ac.uk' },
      }),
    ]);
    mockedListAdminAudit.mockResolvedValue([
      {
        id: 'aud-1',
        actorId: 'admin-1',
        action: 'tradein.assess',
        targetType: 'tradeIn',
        targetId: 't-1',
        summary: 'Approved EX-1234ABCD at £41',
        at: NOW,
      },
    ]);

    renderAdmin('/admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Admin console' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Trade-ins' })).toHaveAttribute(
      'href',
      '/admin/trade-ins',
    );
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/admin/users');

    expect(await screen.findByRole('heading', { name: 'Trade-ins awaiting review' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assess request' })).toHaveAttribute(
      'href',
      '/admin/trade-ins/t-1',
    );
    expect(screen.getByText('OR-1234ABCD')).toBeInTheDocument();
    expect(screen.getByText('Approved EX-1234ABCD at £41')).toBeInTheDocument();
    expect(mockedListAdminReports).toHaveBeenCalledWith('open');
    expect(screen.getByText('Trade-ins to review')).toBeInTheDocument();
  });
});

describe('AdminTradeInsPage', () => {
  it('lists requests with value/payment state and filters by status', async () => {
    const pending = makeAdminTradeIn({ status: 'pending' });
    const underReview = makeAdminTradeIn({
      id: 't-2',
      reference: 'EX-2222BBBB',
      status: 'under_review',
    });
    mockedListAdminTradeIns.mockResolvedValue([pending, underReview]);

    renderAdmin('/admin/trade-ins');

    expect(await screen.findByRole('link', { name: 'EX-1234ABCD' })).toHaveAttribute(
      'href',
      '/admin/trade-ins/t-1',
    );
    expect(screen.getByRole('link', { name: 'EX-2222BBBB' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assess' })).toBeInTheDocument();
    expect(screen.getAllByText('Indicative').length).toBeGreaterThan(0);

    mockedListAdminTradeIns.mockResolvedValue([pending]);
    fireEvent.change(screen.getByLabelText('Filter trade-ins by status'), {
      target: { value: 'pending' },
    });
    await waitFor(() => expect(mockedListAdminTradeIns).toHaveBeenLastCalledWith('pending'));
    expect(await screen.findByRole('link', { name: 'EX-1234ABCD' })).toBeInTheDocument();
  });

  it('shows an empty state with a way to clear the filter', async () => {
    mockedListAdminTradeIns.mockResolvedValue([]);
    renderAdmin('/admin/trade-ins?status=rejected');

    expect(await screen.findByText('No exchange requests with that status')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show all statuses' })).toBeInTheDocument();
    expect(mockedListAdminTradeIns).toHaveBeenCalledWith('rejected');
  });
});

describe('AdminTradeInPage', () => {
  it('moves a pending request into review through the explicit open action', async () => {
    const pending = makeAdminTradeIn({
      status: 'pending',
      history: [
        {
          status: 'pending',
          at: '2026-12-20T12:00:00.000Z',
          by: 'u-student',
          note: 'Request submitted',
        },
      ],
    });
    const opened = makeAdminTradeIn();
    mockedGetAdminTradeIn.mockResolvedValue(pending);
    mockedOpenAdminTradeIn.mockResolvedValue(opened);

    renderAdmin('/admin/trade-ins/t-1');

    expect(await screen.findByRole('heading', { level: 1, name: 'EX-1234ABCD' })).toBeInTheDocument();
    await waitFor(() => expect(mockedOpenAdminTradeIn).toHaveBeenCalledWith('t-1'));
    expect(screen.getByRole('heading', { name: 'Assess trade-in value' })).toBeInTheDocument();
  });

  it('assesses, records payment and completes an exchange request', async () => {
    const underReview = makeAdminTradeIn();
    const approved = makeAdminTradeIn({
      status: 'approved',
      valuation: {
        assessedValuePence: 9500,
        assessedBy: 'admin-1',
        assessedAt: NOW,
        notes: 'Confirmed from photos.',
        rejectionReason: null,
      },
      pricing: {
        partPricePence: 12900,
        tradeInValuePence: 9500,
        appliedCreditPence: 9500,
        unusedCreditPence: 0,
        serviceFeePence: 0,
        postagePence: 0,
        payablePence: 3400,
        currency: 'GBP',
      },
      history: [
        ...underReview.history,
        { status: 'approved', at: NOW, by: 'admin-1', note: 'Trade-in value approved' },
      ],
    });
    const paid = makeAdminTradeIn({
      ...approved,
      payment: { status: 'paid', provider: 'recorded', sessionId: null, paidAt: NOW },
    });
    const completed = makeAdminTradeIn({
      ...paid,
      status: 'completed',
      history: [
        ...paid.history,
        { status: 'completed', at: NOW, by: 'admin-1', note: 'Handover completed' },
      ],
    });
    mockedGetAdminTradeIn.mockResolvedValue(underReview);
    mockedAssessTradeIn.mockResolvedValue(approved);
    mockedMarkTradeInPaid.mockResolvedValue(paid);
    mockedCompleteTradeIn.mockResolvedValue(completed);

    renderAdmin('/admin/trade-ins/t-1');

    expect(await screen.findByRole('heading', { level: 1, name: 'EX-1234ABCD' })).toBeInTheDocument();
    expect(screen.getByAltText('Old part photo 1 for EX-1234ABCD')).toHaveAttribute(
      'src',
      '/api/images/img-1',
    );
    expect(screen.getByText(/Light scratches on the back glass\./)).toBeInTheDocument();
    expect(screen.getByText('Ada Student')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Assess trade-in value' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Approve trade-in value' }));
    expect((await screen.findAllByText('Enter the value you are offering')).length).toBeGreaterThan(0);
    expect(mockedAssessTradeIn).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Assessed trade-in value (£)'), {
      target: { value: '95' },
    });
    fireEvent.change(screen.getByLabelText(/Assessment notes/i), {
      target: { value: 'Confirmed from photos.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve trade-in value' }));

    await waitFor(() =>
      expect(mockedAssessTradeIn).toHaveBeenCalledWith('t-1', {
        assessedValuePence: 9500,
        notes: 'Confirmed from photos.',
      }),
    );
    expect(
      await screen.findByText('Trade-in value approved at £95. The student has been notified.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Assess trade-in value' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark as paid' }));
    const payDialog = screen.getByRole('dialog', { name: 'Mark EX-1234ABCD as paid?' });
    fireEvent.click(within(payDialog).getByRole('button', { name: 'Mark as paid' }));
    await waitFor(() => expect(mockedMarkTradeInPaid).toHaveBeenCalledWith('t-1'));
    expect(
      await screen.findByText(
        'Payment recorded for EX-1234ABCD. You can complete the handover once the student has collected the part.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Complete exchange' }));
    const completeDialog = screen.getByRole('dialog', {
      name: 'Complete exchange request EX-1234ABCD?',
    });
    fireEvent.click(within(completeDialog).getByRole('button', { name: 'Complete exchange' }));
    await waitFor(() => expect(mockedCompleteTradeIn).toHaveBeenCalledWith('t-1'));
    expect(
      await screen.findByText('Exchange request EX-1234ABCD is complete. The student has been notified.'),
    ).toBeInTheDocument();
    expect(screen.getByText('This exchange is complete. No further action is needed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Complete exchange' })).not.toBeInTheDocument();
  });

  it('rejects a request with a required reason after confirmation', async () => {
    const underReview = makeAdminTradeIn();
    const rejected = makeAdminTradeIn({
      status: 'rejected',
      valuation: {
        assessedValuePence: null,
        assessedBy: 'admin-1',
        assessedAt: NOW,
        notes: '',
        rejectionReason: 'Battery is swollen and unsafe.',
      },
      history: [
        ...underReview.history,
        { status: 'rejected', at: NOW, by: 'admin-1', note: 'Battery is swollen and unsafe.' },
      ],
    });
    mockedGetAdminTradeIn.mockResolvedValue(underReview);
    mockedRejectTradeIn.mockResolvedValue(rejected);

    renderAdmin('/admin/trade-ins/t-1');
    await screen.findByRole('heading', { level: 1, name: 'EX-1234ABCD' });

    fireEvent.click(screen.getByRole('button', { name: 'Reject request' }));
    expect(screen.getByText('Give a short reason the student can act on')).toBeInTheDocument();
    expect(mockedRejectTradeIn).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Reason for rejection'), {
      target: { value: 'Battery is swollen and unsafe.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reject request' }));
    const dialog = screen.getByRole('dialog', { name: 'Reject exchange request EX-1234ABCD?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject request' }));

    await waitFor(() =>
      expect(mockedRejectTradeIn).toHaveBeenCalledWith(
        't-1',
        'Battery is swollen and unsafe.',
      ),
    );
    expect(
      await screen.findByText(
        'Exchange request EX-1234ABCD was rejected. The student has been notified with your reason.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Request rejected.')).toBeInTheDocument();
    expect(screen.getAllByText('Battery is swollen and unsafe.').length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Assess trade-in value' })).not.toBeInTheDocument();
  });

  it('shows a not-found state when the request does not exist', async () => {
    mockedGetAdminTradeIn.mockRejectedValue(new ApiError('Missing', 404, 'not_found'));
    renderAdmin('/admin/trade-ins/missing');

    expect(await screen.findByText("We couldn't find that exchange request")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assessment queue' })).toHaveAttribute(
      'href',
      '/admin/trade-ins',
    );
  });
});

describe('AdminListingsPage', () => {
  it('requires a reason before removing a listing, then updates and restores', async () => {
    const active = makeListing();
    const removed = makeListing({
      id: 'l-removed',
      title: 'Removed part',
      status: 'removed',
      moderation: {
        state: 'removed',
        reason: 'Misleading photos',
        by: 'admin-1',
        at: '2026-12-22T10:00:00.000Z',
      },
    });
    const sold = makeListing({ id: 'l-sold', title: 'Sold part', status: 'sold' });
    mockedListAdminListings.mockResolvedValue([active, removed, sold]);

    renderAdmin('/admin/listings');

    expect(await screen.findByText('iPhone 13 OLED screen')).toBeInTheDocument();
    expect(screen.getByText('Reason: Misleading photos')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove "iPhone 13 OLED screen"?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove listing' }));
    expect(screen.getByText('Give a short reason the seller can act on')).toBeInTheDocument();
    expect(mockedRemoveAdminListing).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Reason shown to the seller'), {
      target: { value: 'Misleading description' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove listing' }));

    await waitFor(() =>
      expect(mockedRemoveAdminListing).toHaveBeenCalledWith('l-1', 'Misleading description'),
    );
    expect(
      await screen.findByText(
        'Listing "iPhone 13 OLED screen" was removed. The seller was notified with your reason.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Reason: Misleading description')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(2);

    const removedRow = screen.getByText('Removed part').closest('tr');
    expect(removedRow).not.toBeNull();
    fireEvent.click(within(removedRow as HTMLElement).getByRole('button', { name: 'Restore' }));
    const restoreDialog = screen.getByRole('dialog', { name: 'Restore "Removed part"?' });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: 'Restore listing' }));

    await waitFor(() => expect(mockedRestoreAdminListing).toHaveBeenCalledWith('l-removed'));
    expect(
      await screen.findByText('Listing "Removed part" is live on the marketplace again.'),
    ).toBeInTheDocument();
  });

  it('surfaces a conflict when a listing cannot be removed', async () => {
    mockedListAdminListings.mockResolvedValue([makeListing()]);
    mockedRemoveAdminListing.mockRejectedValue(
      new ApiError(
        'This listing is sold or reserved for a buyer, so it cannot be removed.',
        409,
        'invalid_transition',
      ),
    );
    renderAdmin('/admin/listings');

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    fireEvent.change(screen.getByLabelText('Reason shown to the seller'), {
      target: { value: 'Prohibited item' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remove listing' }));

    expect(
      await screen.findByText('This listing is sold or reserved for a buyer, so it cannot be removed.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(mockedListAdminListings).toHaveBeenCalledTimes(2));
  });
});

describe('AdminReportsPage', () => {
  it('resolves an open report with a note and removes the listing when requested', async () => {
    const open = makeAdminReport();
    const resolved = makeAdminReport({
      id: 'rep-9999',
      status: 'dismissed',
      resolution: 'No issue found.',
      resolvedBy: 'admin-1',
      resolvedAt: NOW,
      details: 'Spam report.',
    });
    mockedListAdminReports.mockResolvedValue([open, resolved]);
    mockedResolveAdminReport.mockResolvedValue({
      ...open,
      status: 'actioned',
      resolution: 'Removed misleading listing',
      resolvedBy: 'admin-1',
      resolvedAt: NOW,
      target: { ...open.target!, status: 'removed' },
    });

    renderAdmin('/admin/reports');

    expect(await screen.findByRole('heading', { name: 'Reports queue' })).toBeInTheDocument();
    expect(mockedListAdminReports).toHaveBeenCalledWith('open');
    expect(await screen.findByText('The photos are not of the actual part.')).toBeInTheDocument();
    expect(screen.getByText('Spam report.')).toBeInTheDocument();
    expect(screen.getByText('No issue found.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark actioned' }));
    expect(screen.getByText('Add a short note explaining the outcome')).toBeInTheDocument();
    expect(mockedResolveAdminReport).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Resolution note'), {
      target: { value: 'Removed misleading listing' },
    });
    fireEvent.click(
      screen.getByLabelText('Also remove the reported listing from the marketplace'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mark actioned' }));

    await waitFor(() =>
      expect(mockedResolveAdminReport).toHaveBeenCalledWith('rep-1234', {
        resolution: 'actioned',
        note: 'Removed misleading listing',
        removeListing: true,
      }),
    );
    expect(await screen.findByText('Report rep-1234 resolved as actioned.')).toBeInTheDocument();
    expect(screen.queryByText('The photos are not of the actual part.')).not.toBeInTheDocument();
  });

  it('dismisses a report without removing the listing', async () => {
    const open = makeAdminReport();
    mockedListAdminReports.mockResolvedValue([open]);
    mockedResolveAdminReport.mockResolvedValue({
      ...open,
      status: 'dismissed',
      resolution: 'No issue found with this listing.',
      resolvedBy: 'admin-1',
      resolvedAt: NOW,
    });
    renderAdmin('/admin/reports');

    fireEvent.change(await screen.findByLabelText('Resolution note'), {
      target: { value: 'No issue found with this listing.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss report' }));

    await waitFor(() =>
      expect(mockedResolveAdminReport).toHaveBeenCalledWith('rep-1234', {
        resolution: 'dismissed',
        note: 'No issue found with this listing.',
        removeListing: false,
      }),
    );
    expect(await screen.findByText('Report rep-1234 resolved as dismissed.')).toBeInTheDocument();
  });
});

describe('AdminOrdersPage', () => {
  const pendingOrder = (): Order =>
    makeOrder({
      status: 'pending_payment',
      buyer: { id: 'u-buyer', displayName: 'Alex Buyer', email: 'buyer@ucl.ac.uk' },
      seller: { id: 'u-seller', displayName: 'Sam Seller', email: 'seller@ucl.ac.uk' },
    });

  it('records a payment for a pending order after confirmation', async () => {
    const pending = pendingOrder();
    const paid: Order = {
      ...pending,
      status: 'paid',
      payment: {
        provider: 'recorded',
        sessionId: null,
        paymentIntentId: null,
        status: 'paid',
        paidAt: NOW,
      },
    };
    mockedListAdminOrders.mockResolvedValue([pending]);
    mockedMarkAdminOrderPaid.mockResolvedValue(paid);

    renderAdmin('/admin/orders');

    expect(await screen.findByText('OR-1234ABCD')).toBeInTheDocument();
    expect(screen.getByText('Held until receipt is confirmed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark as paid' }));
    const dialog = screen.getByRole('dialog', { name: 'Mark order OR-1234ABCD as paid?' });
    fireEvent.change(within(dialog).getByLabelText(/Payment note/i), {
      target: { value: 'Cash on collection' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() => expect(mockedMarkAdminOrderPaid).toHaveBeenCalledWith('ord-1', 'Cash on collection'));
    expect(
      await screen.findByText(
        'Payment recorded for order OR-1234ABCD. The buyer and seller have been notified.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as paid' })).not.toBeInTheDocument();
  });

  it('filters orders by status', async () => {
    mockedListAdminOrders.mockResolvedValue([]);
    renderAdmin('/admin/orders');

    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter orders by status'), {
      target: { value: 'paid' },
    });
    await waitFor(() => expect(mockedListAdminOrders).toHaveBeenLastCalledWith('paid'));
    expect(await screen.findByText('No orders with that status')).toBeInTheDocument();
  });
});

describe('AdminUsersPage', () => {
  it('suspends and restores a student account after confirmation', async () => {
    const active = makeAdminUser();
    const suspended = makeAdminUser({ status: 'suspended' });
    const otherSuspended = makeAdminUser({
      id: 'u-2',
      email: 'grace@ucl.ac.uk',
      displayName: 'Grace Suspended',
      status: 'suspended',
    });
    const admin = makeAdminUser({
      id: 'u-admin',
      email: 'admin@reloop.test',
      displayName: 'ReLoop Admin',
      role: 'admin',
      studentStatus: 'not-student',
    });
    mockedListAdminUsers.mockResolvedValue([active, otherSuspended, admin]);
    mockedSuspendAdminUser.mockResolvedValue(suspended);
    mockedRestoreAdminUser.mockResolvedValue(
      makeAdminUser({ id: 'u-2', email: 'grace@ucl.ac.uk', displayName: 'Grace Suspended', status: 'active' }),
    );

    renderAdmin('/admin/users');

    expect(await screen.findByText('Ada Student')).toBeInTheDocument();
    expect(screen.getByText('Protected')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Suspend' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    const suspendDialog = screen.getByRole('dialog', { name: 'Suspend Ada Student?' });
    fireEvent.click(within(suspendDialog).getByRole('button', { name: 'Suspend account' }));

    await waitFor(() => expect(mockedSuspendAdminUser).toHaveBeenCalledWith('u-1'));
    expect(
      await screen.findByText(
        'Account ada@ucl.ac.uk suspended. They have been signed out and cannot sign in.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(2);

    const graceRow = screen.getByText('Grace Suspended').closest('tr');
    expect(graceRow).not.toBeNull();
    fireEvent.click(within(graceRow as HTMLElement).getByRole('button', { name: 'Restore' }));
    const restoreDialog = screen.getByRole('dialog', { name: 'Restore Grace Suspended?' });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: 'Restore account' }));

    await waitFor(() => expect(mockedRestoreAdminUser).toHaveBeenCalledWith('u-2'));
    expect(
      await screen.findByText('Account grace@ucl.ac.uk restored. They can sign in again.'),
    ).toBeInTheDocument();
  });
});

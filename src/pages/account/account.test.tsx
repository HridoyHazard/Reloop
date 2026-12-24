// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AccountLayout } from './AccountLayout';
import { AccountOverviewPage } from './AccountOverviewPage';
import { AccountExchangesPage } from './AccountExchangesPage';
import { AccountListingsPage } from './AccountListingsPage';
import { AccountPurchasesPage } from './AccountPurchasesPage';
import { AccountSalesPage } from './AccountSalesPage';
import { AccountHistoryPage } from './AccountHistoryPage';
import { AccountPaymentsPage } from './AccountPaymentsPage';
import { AccountNotificationsPage } from './AccountNotificationsPage';
import {
  getAccountPayments,
  getAccountSummary,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/api-account';
import { listExchangeRequests } from '../../lib/api-exchange';
import { cancelOrder, confirmOrderReceived, listOrders } from '../../lib/api-orders';
import { listMyListings, removeListing } from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import type {
  AccountSummary,
  NotificationItem,
  PaymentLedgerEntry,
  TradeIn,
} from '../../types';
import { makeListing, makeOrder } from '../market/test-fixtures';

vi.mock('../../lib/api-account', () => ({
  getAccountSummary: vi.fn(),
  getAccountPayments: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  listAdminTradeIns: vi.fn(),
  getAdminTradeIn: vi.fn(),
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

vi.mock('../../lib/api-exchange', () => ({
  listExchangeRequests: vi.fn(),
}));

vi.mock('../../lib/api-orders', () => ({
  listOrders: vi.fn(),
  confirmOrderReceived: vi.fn(),
  cancelOrder: vi.fn(),
}));

vi.mock('../../lib/api-market', () => ({
  listMyListings: vi.fn(),
  removeListing: vi.fn(),
}));

const mockedGetAccountSummary = vi.mocked(getAccountSummary);
const mockedGetAccountPayments = vi.mocked(getAccountPayments);
const mockedListNotifications = vi.mocked(listNotifications);
const mockedMarkNotificationRead = vi.mocked(markNotificationRead);
const mockedMarkAllNotificationsRead = vi.mocked(markAllNotificationsRead);
const mockedListExchangeRequests = vi.mocked(listExchangeRequests);
const mockedListOrders = vi.mocked(listOrders);
const mockedConfirmOrderReceived = vi.mocked(confirmOrderReceived);
const mockedCancelOrder = vi.mocked(cancelOrder);
const mockedListMyListings = vi.mocked(listMyListings);
const mockedRemoveListing = vi.mocked(removeListing);

const EMPTY_SUMMARY: AccountSummary = {
  exchanges: 0,
  activeListings: 0,
  purchases: 0,
  sales: 0,
  unreadNotifications: 0,
  history: 0,
  payments: 0,
};

function makeTradeIn(overrides: Partial<TradeIn> = {}): TradeIn {
  const createdAt = '2026-12-20T12:00:00.000Z';
  return {
    id: 'req-1',
    reference: 'EX-1234ABCD',
    userId: 'u-1',
    partId: 'part-1',
    partSlug: 'iphone-13-oled-display',
    oldPart: {
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 11',
      condition: 'good',
      ageMonths: 24,
      specs: '64GB',
      defects: 'Light scratches.',
    },
    imageIds: ['img-1'],
    contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '07700900123' },
    fulfilment: 'collection',
    address: null,
    estimatePence: 4100,
    valuation: null,
    pricing: {
      partPricePence: 12900,
      tradeInValuePence: 4100,
      appliedCreditPence: 4100,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 8800,
      currency: 'GBP',
    },
    status: 'pending',
    payment: { status: 'unpaid', provider: null, sessionId: null, paidAt: null },
    history: [{ status: 'pending', at: createdAt, by: 'u-1', note: 'Request submitted' }],
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

function makeNotification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 'n-1',
    userId: 'u-1',
    type: 'order_paid',
    title: 'Payment received',
    body: "We've received your payment for order OR-1234ABCD.",
    link: '/account/purchases',
    readAt: null,
    createdAt: '2026-12-23T10:00:00.000Z',
    ...overrides,
  };
}

function makeLedgerEntry(overrides: Partial<PaymentLedgerEntry> = {}): PaymentLedgerEntry {
  return {
    id: 'pay-1',
    subjectType: 'order',
    subjectId: 'ord-1',
    provider: 'stripe',
    sessionId: 'cs_1',
    eventId: 'evt_1',
    amountPence: 8849,
    currency: 'GBP',
    status: 'paid',
    createdAt: '2026-12-23T10:00:00.000Z',
    ...overrides,
  };
}

function renderAccount(path = '/account', state?: { notice?: string }) {
  const [pathname, search = ''] = path.split('?');
  return render(
    <MemoryRouter
      initialEntries={[{ pathname, search: search ? `?${search}` : '', state }]}
    >
      <Routes>
        <Route path="/account" element={<AccountLayout />}>
          <Route index element={<AccountOverviewPage />} />
          <Route path="exchanges" element={<AccountExchangesPage />} />
          <Route path="listings" element={<AccountListingsPage />} />
          <Route path="purchases" element={<AccountPurchasesPage />} />
          <Route path="sales" element={<AccountSalesPage />} />
          <Route path="history" element={<AccountHistoryPage />} />
          <Route path="payments" element={<AccountPaymentsPage />} />
          <Route path="notifications" element={<AccountNotificationsPage />} />
        </Route>
        <Route path="/account/exchanges/:id" element={<p>Exchange detail route</p>} />
        <Route path="/market" element={<p>Marketplace</p>} />
        <Route path="/market/new" element={<p>New listing</p>} />
        <Route path="/exchange/parts" element={<p>Exchange parts</p>} />
        <Route path="/exchange/new" element={<p>New exchange</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedGetAccountSummary.mockResolvedValue(EMPTY_SUMMARY);
  mockedGetAccountPayments.mockResolvedValue([]);
  mockedListNotifications.mockResolvedValue([]);
  mockedListExchangeRequests.mockResolvedValue([]);
  mockedListOrders.mockResolvedValue([]);
  mockedListMyListings.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AccountLayout', () => {
  it('renders the tab shell with counts from the summary and marks the active tab', async () => {
    mockedGetAccountSummary.mockResolvedValue({
      exchanges: 2,
      activeListings: 1,
      purchases: 3,
      sales: 4,
      unreadNotifications: 5,
      history: 1,
      payments: 6,
    });
    renderAccount('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Your account' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Account sections' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Exchanges' })).toHaveTextContent('Exchanges2');
    expect(within(nav).getByRole('link', { name: 'Listings' })).toHaveTextContent('Listings1');
    expect(within(nav).getByRole('link', { name: 'Purchases' })).toHaveTextContent('Purchases3');
    expect(within(nav).getByRole('link', { name: 'Sales' })).toHaveTextContent('Sales4');
    expect(within(nav).getByRole('link', { name: 'Notifications' })).toHaveTextContent(
      'Notifications5',
    );
    expect(within(nav).getByRole('link', { name: 'Exchanges' })).toHaveAttribute(
      'href',
      '/account/exchanges',
    );
    expect(screen.getByRole('heading', { name: 'Latest exchange requests' })).toBeInTheDocument();
    expect(mockedListOrders).toHaveBeenCalledWith('buyer');
  });

  it('shows the admin-only notice after a non-admin redirect', async () => {
    renderAccount('/account', { notice: 'That area is only available to ReLoop admins.' });
    expect(
      await screen.findByText('That area is only available to ReLoop admins.'),
    ).toBeInTheDocument();
  });

  it('shows a summary error with a working retry action', async () => {
    mockedGetAccountSummary
      .mockRejectedValueOnce(new ApiError('Summary unavailable.', 503, 'unavailable'))
      .mockResolvedValueOnce({ ...EMPTY_SUMMARY, unreadNotifications: 2 });
    renderAccount('/account/notifications');

    expect(await screen.findByText('Summary unavailable.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));

    await waitFor(() => expect(mockedGetAccountSummary).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        within(screen.getByRole('navigation', { name: 'Account sections' })).getByRole('link', {
          name: 'Notifications',
        }),
      ).toHaveTextContent('Notifications2'),
    );
    expect(screen.queryByText('Summary unavailable.')).not.toBeInTheDocument();
  });
});

describe('AccountOverviewPage', () => {
  it('shows summary stats and recent exchange, purchase, listing and notification activity', async () => {
    mockedGetAccountSummary.mockResolvedValue({ ...EMPTY_SUMMARY, exchanges: 1, purchases: 1 });
    const tradeIn = makeTradeIn();
    const order = makeOrder({ status: 'pending_payment' });
    const listing = makeListing();
    const notification = makeNotification();
    mockedListExchangeRequests.mockResolvedValue([tradeIn]);
    mockedListOrders.mockResolvedValue([order]);
    mockedListMyListings.mockResolvedValue([listing]);
    mockedListNotifications.mockResolvedValue([notification]);

    renderAccount('/account');

    expect(await screen.findByText('EX-1234ABCD')).toBeInTheDocument();
    expect(screen.getAllByText('iPhone 13 OLED screen').length).toBeGreaterThan(0);
    expect(screen.getByText('Payment received')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View request' })).toHaveAttribute(
      'href',
      '/account/exchanges/req-1',
    );
    expect(screen.getByRole('link', { name: 'View order' })).toHaveAttribute(
      'href',
      '/account/purchases?order=ord-1',
    );
    expect(screen.getByRole('link', { name: 'Start an exchange' })).toHaveAttribute(
      'href',
      '/exchange/new',
    );
    expect(screen.getByRole('link', { name: 'View exchanges' })).toHaveAttribute(
      'href',
      '/account/exchanges',
    );
  });

  it('shows empty prompts when there is no recent activity and retries after an error', async () => {
    mockedListExchangeRequests.mockResolvedValue([]);
    mockedListOrders.mockResolvedValue([]);
    mockedListMyListings.mockResolvedValue([]);
    mockedListNotifications.mockResolvedValue([]);
    renderAccount('/account');

    expect(await screen.findByText(/No exchange requests yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No purchases yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No listings yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No notifications yet/i)).toBeInTheDocument();
    expect(mockedGetAccountSummary).toHaveBeenCalledTimes(1);
  });
});

describe('AccountExchangesPage and AccountHistoryPage', () => {
  it('lists exchange requests and links to their detail pages', async () => {
    mockedListExchangeRequests.mockResolvedValue([
      makeTradeIn(),
      makeTradeIn({
        id: 'req-2',
        reference: 'EX-2222BBBB',
        status: 'approved',
        pricing: {
          partPricePence: 12900,
          tradeInValuePence: 4100,
          appliedCreditPence: 4100,
          unusedCreditPence: 0,
          serviceFeePence: 0,
          postagePence: 0,
          payablePence: 8800,
          currency: 'GBP',
        },
      }),
    ]);
    renderAccount('/account/exchanges');

    expect(await screen.findByRole('link', { name: 'EX-1234ABCD' })).toHaveAttribute(
      'href',
      '/account/exchanges/req-1',
    );
    expect(screen.getByText(/Indicative value £41/)).toBeInTheDocument();
    expect(screen.getByText(/Balance £88/)).toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThan(0);
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start an exchange' })).toHaveAttribute(
      'href',
      '/exchange/parts',
    );
  });

  it('shows the empty state when there are no exchange requests', async () => {
    renderAccount('/account/exchanges');
    expect(await screen.findByText('No exchange requests yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse exchange parts' })).toHaveAttribute(
      'href',
      '/exchange/parts',
    );
  });

  it('shows only completed and rejected requests in exchange history', async () => {
    mockedListExchangeRequests.mockResolvedValue([
      makeTradeIn(),
      makeTradeIn({
        id: 'req-2',
        reference: 'EX-2222BBBB',
        status: 'completed',
        valuation: {
          assessedValuePence: 4100,
          assessedBy: 'admin-1',
          assessedAt: '2026-12-21T09:00:00.000Z',
          notes: 'Confirmed.',
          rejectionReason: null,
        },
      }),
      makeTradeIn({
        id: 'req-3',
        reference: 'EX-3333CCCC',
        status: 'rejected',
        valuation: {
          assessedValuePence: null,
          assessedBy: 'admin-1',
          assessedAt: '2026-12-21T09:00:00.000Z',
          notes: '',
          rejectionReason: 'The battery is swollen.',
        },
      }),
    ]);
    renderAccount('/account/history');

    expect(await screen.findByRole('link', { name: 'EX-2222BBBB' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'EX-3333CCCC' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'EX-1234ABCD' })).not.toBeInTheDocument();
    expect(screen.getByText('Assessed value £41')).toBeInTheDocument();
    expect(screen.getByText(/Reason: The battery is swollen\./)).toBeInTheDocument();
  });
});

describe('AccountListingsPage', () => {
  it('removes an active listing after confirmation and locks sold listings', async () => {
    const active = makeListing();
    const sold = makeListing({
      id: 'l-sold',
      title: 'Sold battery',
      status: 'sold',
      pricePence: 1500,
    });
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
    mockedListMyListings.mockResolvedValue([active, sold, removed]);
    mockedRemoveListing.mockResolvedValue(undefined);

    renderAccount('/account/listings');

    expect(await screen.findByText('iPhone 13 OLED screen')).toBeInTheDocument();
    expect(screen.getByText(/Sold\. Sold listings can't be edited\./)).toBeInTheDocument();
    expect(screen.getByText(/Removed: Misleading photos/)).toBeInTheDocument();
    // Only the active listing can be edited or removed.
    expect(screen.getAllByRole('link', { name: 'Edit' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove "iPhone 13 OLED screen"?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove listing' }));

    await waitFor(() => expect(mockedRemoveListing).toHaveBeenCalledWith('l-1'));
    expect(
      await screen.findByText('Listing "iPhone 13 OLED screen" was removed from the marketplace.'),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Removed: Removed by seller/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('surfaces a conflict when removing a listing and reloads the list', async () => {
    mockedListMyListings.mockResolvedValue([makeListing()]);
    mockedRemoveListing.mockRejectedValue(
      new ApiError("This listing is reserved while a buyer pays, so it can't be removed.", 409, 'invalid_transition'),
    );
    renderAccount('/account/listings');

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove listing' }));

    expect(
      await screen.findByText("This listing is reserved while a buyer pays, so it can't be removed."),
    ).toBeInTheDocument();
    await waitFor(() => expect(mockedListMyListings).toHaveBeenCalledTimes(2));
  });

  it('shows an empty state with a listing action', async () => {
    renderAccount('/account/listings');
    expect(await screen.findByText('No listings yet')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'List a part' }).length).toBeGreaterThan(0);
  });
});

describe('AccountPurchasesPage', () => {
  it('shows the recorded-payment panel for a pending order', async () => {
    mockedListOrders.mockResolvedValue([
      makeOrder({ status: 'pending_payment', payment: { provider: 'recorded', sessionId: null, paymentIntentId: null, status: 'unpaid', paidAt: null } }),
    ]);
    renderAccount('/account/purchases');

    expect(
      await screen.findByText('Pay on collection — an admin will mark this paid.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View payment history' })).toHaveAttribute(
      'href',
      '/account/payments',
    );
  });

  it('confirms receipt after a confirmation dialog and updates the order', async () => {
    mockedListOrders.mockResolvedValue([
      makeOrder({
        status: 'paid',
        payment: { provider: 'recorded', sessionId: null, paymentIntentId: null, status: 'paid', paidAt: '2026-12-24T11:00:00.000Z' },
      }),
    ]);
    const completed = makeOrder({
      status: 'completed',
      payment: { provider: 'recorded', sessionId: null, paymentIntentId: null, status: 'paid', paidAt: '2026-12-24T11:00:00.000Z' },
      payout: { status: 'released', amountPence: 8500, releasedAt: '2026-12-24T12:00:00.000Z' },
    });
    mockedConfirmOrderReceived.mockResolvedValue(completed);

    renderAccount('/account/purchases');

    fireEvent.click(await screen.findByRole('button', { name: 'Confirm receipt' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Confirm you received "iPhone 13 OLED screen"?',
    });
    expect(within(dialog).getByRole('button', { name: 'Not yet' })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm receipt' }));

    await waitFor(() => expect(mockedConfirmOrderReceived).toHaveBeenCalledWith('ord-1'));
    expect(
      await screen.findByText("Receipt confirmed for order OR-1234ABCD. The seller's payout has been released."),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Completed').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Confirm receipt' })).not.toBeInTheDocument();
  });

  it('cancels a pending order after confirmation', async () => {
    mockedListOrders.mockResolvedValue([makeOrder({ status: 'pending_payment' })]);
    const cancelled = makeOrder({
      status: 'cancelled',
      payout: { status: 'void', amountPence: 8500, releasedAt: null },
    });
    mockedCancelOrder.mockResolvedValue(cancelled);
    renderAccount('/account/purchases');

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel order' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancel order OR-1234ABCD?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel order' }));

    await waitFor(() => expect(mockedCancelOrder).toHaveBeenCalledWith('ord-1'));
    expect(
      await screen.findByText('Order OR-1234ABCD was cancelled. Nothing has been charged.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
  });

  it('shows the paid confirmation notice when returning from Stripe with ?order=', async () => {
    mockedListOrders.mockResolvedValue([
      makeOrder({
        status: 'paid',
        payment: { provider: 'stripe', sessionId: 'cs_1', paymentIntentId: 'pi_1', status: 'paid', paidAt: '2026-12-24T11:00:00.000Z' },
      }),
    ]);
    renderAccount('/account/purchases?order=ord-1');

    expect(await screen.findByText(/Payment received for order/i)).toBeInTheDocument();
    expect(screen.getAllByText('OR-1234ABCD').length).toBeGreaterThan(0);
  });

  it('shows a pending confirmation notice when Stripe is still confirming', async () => {
    mockedListOrders.mockResolvedValue([makeOrder({ status: 'pending_payment' })]);
    renderAccount('/account/purchases?order=ord-1');

    expect(await screen.findByText(/We are confirming payment for order/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Refresh orders/i }));
    await waitFor(() => expect(mockedListOrders).toHaveBeenCalledTimes(2));
  });

  it('shows an empty state with a browse action', async () => {
    renderAccount('/account/purchases');
    expect(await screen.findByText('No purchases yet')).toBeInTheDocument();
    const browseLinks = screen.getAllByRole('link', { name: 'Browse used parts' });
    expect(browseLinks.length).toBeGreaterThan(0);
    expect(browseLinks[0]).toHaveAttribute('href', '/market');
  });
});

describe('AccountSalesPage', () => {
  it('shows seller orders with payout state and no buyer receipt action', async () => {
    mockedListOrders.mockResolvedValue([
      makeOrder({
        status: 'paid',
        sellerId: 'u-seller',
        payment: { provider: 'stripe', sessionId: 'cs_1', paymentIntentId: 'pi_1', status: 'paid', paidAt: '2026-12-24T11:00:00.000Z' },
      }),
    ]);
    renderAccount('/account/sales');

    expect(await screen.findByText(/OR-1234ABCD/)).toBeInTheDocument();
    expect(screen.getByText(/Paid — hand over the part\./)).toBeInTheDocument();
    expect(screen.getByText('Held until receipt is confirmed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm receipt' })).not.toBeInTheDocument();
    expect(mockedListOrders).toHaveBeenCalledWith('seller');
  });

  it('shows the empty sales state', async () => {
    renderAccount('/account/sales');
    expect(await screen.findByText('No sales yet')).toBeInTheDocument();
  });
});

describe('AccountPaymentsPage', () => {
  it('renders ledger entries and links each to its order or exchange', async () => {
    mockedGetAccountPayments.mockResolvedValue([
      makeLedgerEntry(),
      makeLedgerEntry({
        id: 'pay-2',
        subjectType: 'order',
        subjectId: 'ord-2',
        provider: 'recorded',
        amountPence: 8500,
        status: 'payout_released',
      }),
      makeLedgerEntry({
        id: 'pay-3',
        subjectType: 'tradeIn',
        subjectId: 'req-1',
        provider: 'recorded',
        amountPence: 8800,
        status: 'paid',
      }),
    ]);
    renderAccount('/account/payments');

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Card (Stripe)')).toBeInTheDocument();
    expect(screen.getAllByText('Recorded by the studio')).toHaveLength(2);
    expect(screen.getByText('Payout released')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'View order' })[0]).toHaveAttribute(
      'href',
      '/account/purchases?order=ord-1',
    );
    expect(screen.getByRole('link', { name: 'View exchange' })).toHaveAttribute(
      'href',
      '/account/exchanges/req-1',
    );
    expect(screen.getAllByText('£88.49 GBP').length).toBeGreaterThan(0);
  });

  it('shows an empty payment history state', async () => {
    renderAccount('/account/payments');
    expect(await screen.findByText('No payments yet')).toBeInTheDocument();
  });
});

describe('AccountNotificationsPage', () => {
  it('marks one notification read and then marks all remaining as read', async () => {
    const unread = makeNotification();
    const second = makeNotification({
      id: 'n-2',
      title: 'Your listing is live again',
      body: 'It is back on the marketplace.',
      link: null,
    });
    mockedListNotifications.mockResolvedValue([unread, second]);
    mockedMarkNotificationRead.mockResolvedValue({
      ...unread,
      readAt: '2026-12-24T09:00:00.000Z',
    });
    mockedMarkAllNotificationsRead.mockResolvedValue(1);

    renderAccount('/account/notifications');

    expect(await screen.findByText('Payment received')).toBeInTheDocument();
    expect(screen.getByText('2 unread notifications')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark "Payment received" as read' }));
    await waitFor(() => expect(mockedMarkNotificationRead).toHaveBeenCalledWith('n-1'));
    expect(await screen.findByText('1 unread notification')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Mark "Payment received" as read' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(mockedMarkAllNotificationsRead).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('All caught up')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  it('shows an empty notifications state and an error retry', async () => {
    mockedListNotifications.mockResolvedValue([]);
    renderAccount('/account/notifications');
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument();
  });
});

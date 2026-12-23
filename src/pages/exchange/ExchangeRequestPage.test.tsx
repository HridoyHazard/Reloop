// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ExchangeRequestPage } from './ExchangeRequestPage';
import {
  cancelExchangeRequest,
  checkoutExchangeRequest,
  getExchangeRequest,
} from '../../lib/api-exchange';
import { ApiError } from '../../lib/api';
import { makePricing, makeTradeIn } from './test-fixtures';

vi.mock('../../lib/api-exchange', () => ({
  listParts: vi.fn(),
  getPart: vi.fn(),
  estimateTradeIn: vi.fn(),
  createExchangeRequest: vi.fn(),
  listExchangeRequests: vi.fn(),
  getExchangeRequest: vi.fn(),
  cancelExchangeRequest: vi.fn(),
  checkoutExchangeRequest: vi.fn(),
}));

const mockedGetRequest = vi.mocked(getExchangeRequest);
const mockedCancel = vi.mocked(cancelExchangeRequest);
const mockedCheckout = vi.mocked(checkoutExchangeRequest);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage(
  id = 'req-1',
  state?: { notice?: string },
  path = `/account/exchanges/${id}`,
) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <Routes>
        <Route path="/account/exchanges/:id" element={<ExchangeRequestPage />} />
        <Route path="/account/exchanges" element={<p>Requests list</p>} />
        <Route path="/account" element={<p>Account dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const APPROVED_PAYMENT_UNPAID = { status: 'unpaid' as const, provider: null, sessionId: null, paidAt: null };

describe('ExchangeRequestPage', () => {
  it('shows a pending request with its reference, timeline, photos and breakdown', async () => {
    mockedGetRequest.mockResolvedValue(makeTradeIn());
    renderPage('req-1', { notice: 'Exchange request EX-1234ABCD submitted.' });

    expect(await screen.findByRole('heading', { name: 'EX-1234ABCD' })).toBeInTheDocument();
    expect(screen.getByText('Exchange request EX-1234ABCD submitted.')).toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThan(0);
    expect(screen.getByRole('list', { name: 'Exchange request status history' })).toBeInTheDocument();
    const photo = screen.getByAltText('Old part photo 1 for EX-1234ABCD');
    expect(photo).toBeInTheDocument();
    expect(photo.getAttribute('src')).toContain('/api/images/img-1');
    expect(screen.getByText(/Indicative only/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw request' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pay difference/i })).not.toBeInTheDocument();
  });

  it('shows the recorded-payment panel when no card provider is configured', async () => {
    mockedGetRequest.mockResolvedValue(
      makeTradeIn({ status: 'approved', payment: APPROVED_PAYMENT_UNPAID }),
    );
    mockedCheckout.mockResolvedValue({ payments: { mode: 'recorded' }, checkoutUrl: null });
    renderPage();

    const payButton = await screen.findByRole('button', { name: 'Pay difference £88' });
    fireEvent.click(payButton);

    expect(await screen.findByText('Pay on collection — an admin will mark this paid.')).toBeInTheDocument();
    expect(mockedCheckout).toHaveBeenCalledWith('req-1');
    expect(screen.getByText(/The studio will record the payment against this request/i)).toBeInTheDocument();
  });

  it('handles a 409 when paying and refreshes the request', async () => {
    mockedGetRequest
      .mockResolvedValueOnce(makeTradeIn({ status: 'approved', payment: APPROVED_PAYMENT_UNPAID }))
      .mockResolvedValueOnce(makeTradeIn({ status: 'approved', payment: APPROVED_PAYMENT_UNPAID }));
    mockedCheckout.mockRejectedValue(
      new ApiError('This exchange request has no balance to pay right now.', 409, 'invalid_transition'),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pay difference £88' }));

    expect(
      await screen.findByText('This exchange request has no balance to pay right now.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(mockedGetRequest).toHaveBeenCalledTimes(2));
  });

  it('withdraws a pending request after confirmation', async () => {
    mockedGetRequest.mockResolvedValue(makeTradeIn());
    mockedCancel.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw request' }));
    const dialog = screen.getByRole('dialog', { name: /Withdraw exchange request EX-1234ABCD/i });
    expect(within(dialog).getByRole('button', { name: 'Keep request' })).toHaveFocus();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Withdraw request' }));

    await waitFor(() => expect(mockedCancel).toHaveBeenCalledWith('req-1'));
    expect(await screen.findByText(/was withdrawn\. Nothing has been charged/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to your exchange requests/i })).toHaveAttribute(
      'href',
      '/account/exchanges',
    );
  });

  it('closes the withdraw dialog when keeping the request', async () => {
    mockedGetRequest.mockResolvedValue(makeTradeIn());
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep request' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockedCancel).not.toHaveBeenCalled();
  });

  it('shows the rejection reason and no payment due', async () => {
    mockedGetRequest.mockResolvedValue(
      makeTradeIn({
        status: 'rejected',
        estimatePence: 4100,
        pricing: makePricing({ tradeInValuePence: 0, appliedCreditPence: 0, payablePence: 12900 }),
        valuation: {
          assessedValuePence: null,
          assessedBy: 'admin-1',
          assessedAt: '2026-12-21T09:00:00.000Z',
          notes: '',
          rejectionReason: 'The battery is swollen and unsafe to post.',
        },
        history: [
          { status: 'pending', at: '2026-12-20T12:00:00.000Z', by: 'u-1', note: 'Request submitted' },
          { status: 'rejected', at: '2026-12-21T09:00:00.000Z', by: 'admin-1', note: 'Rejected' },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByText(/couldn.t accept this trade-in/i)).toBeInTheDocument();
    expect(screen.getByText(/The battery is swollen and unsafe to post\./)).toBeInTheDocument();
    expect(screen.getByText('No payment is due because this request was not approved.')).toBeInTheDocument();
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Withdraw request/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pay difference/i })).not.toBeInTheDocument();
  });

  it('shows a paid approved request without a pay button', async () => {
    mockedGetRequest.mockResolvedValue(
      makeTradeIn({
        status: 'approved',
        valuation: {
          assessedValuePence: 4100,
          assessedBy: 'admin-1',
          assessedAt: '2026-12-21T09:00:00.000Z',
          notes: 'Confirmed from photos.',
          rejectionReason: null,
        },
        payment: {
          status: 'paid',
          provider: 'recorded',
          sessionId: null,
          paidAt: '2026-12-21T10:00:00.000Z',
        },
        history: [
          { status: 'pending', at: '2026-12-20T12:00:00.000Z', by: 'u-1', note: 'Request submitted' },
          { status: 'under_review', at: '2026-12-21T08:00:00.000Z', by: 'admin-1', note: 'Review started' },
          { status: 'approved', at: '2026-12-21T09:00:00.000Z', by: 'admin-1', note: 'Approved' },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByText(/Payment recorded by the ReLoop studio/i)).toBeInTheDocument();
    expect(screen.getByText('Confirmed trade-in value')).toBeInTheDocument();
    expect(screen.getByText('£41')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pay difference/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Withdraw request' })).not.toBeInTheDocument();
  });

  it('shows the paid confirmation when nothing is payable up front', async () => {
    mockedGetRequest.mockResolvedValue(
      makeTradeIn({
        status: 'completed',
        pricing: makePricing({
          partPricePence: 3900,
          tradeInValuePence: 4100,
          appliedCreditPence: 3900,
          unusedCreditPence: 200,
          payablePence: 0,
        }),
        payment: {
          status: 'paid',
          provider: 'none',
          sessionId: null,
          paidAt: '2026-12-21T09:30:00.000Z',
        },
        history: [
          { status: 'pending', at: '2026-12-20T12:00:00.000Z', by: 'u-1', note: 'Request submitted' },
          { status: 'completed', at: '2026-12-21T10:00:00.000Z', by: 'admin-1', note: 'Collected' },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByText(/Nothing to pay — your trade-in credit covers this exchange in full\./i)).toBeInTheDocument();
    expect(screen.getByText('This exchange is complete. No further payment is due.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pay difference/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Withdraw request/i })).not.toBeInTheDocument();
  });

  it('shows a not-found state when the request does not exist or belongs to someone else', async () => {
    mockedGetRequest.mockRejectedValue(new ApiError('Missing', 404, 'not_found'));
    renderPage('req-missing', undefined, '/account/exchanges/req-missing');

    expect(await screen.findByText("We couldn't find that exchange request")).toBeInTheDocument();
  });

  it('retries after a loading error', async () => {
    mockedGetRequest.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(makeTradeIn());
    renderPage();

    expect(await screen.findByText(/We could not load this exchange request/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await screen.findByRole('heading', { name: 'EX-1234ABCD' });
    expect(mockedGetRequest).toHaveBeenCalledTimes(2);
  });
});

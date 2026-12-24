// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ListingPage } from './ListingPage';
import { getListing, reportListing } from '../../lib/api-market';
import { createOrder } from '../../lib/api-orders';
import { ApiError } from '../../lib/api';
import { useAuth, type AuthContextValue } from '../../lib/auth';
import type { AuthUser } from '../../types';
import { makeListing, makeOrder } from './test-fixtures';

vi.mock('../../lib/api-market', () => ({
  getListing: vi.fn(),
  reportListing: vi.fn(),
}));

vi.mock('../../lib/api-orders', () => ({
  createOrder: vi.fn(),
}));

vi.mock('../../lib/auth', () => ({
  useAuth: vi.fn(),
}));

const mockedGetListing = vi.mocked(getListing);
const mockedReportListing = vi.mocked(reportListing);
const mockedCreateOrder = vi.mocked(createOrder);
const mockedUseAuth = vi.mocked(useAuth);

const BUYER: AuthUser = {
  id: 'u-buyer',
  email: 'buyer@example.ac.uk',
  displayName: 'Alex Buyer',
  role: 'student',
  status: 'active',
  studentStatus: 'verified',
  phone: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const SELLER: AuthUser = {
  ...BUYER,
  id: 'u-seller',
  email: 'seller@example.ac.uk',
  displayName: 'Sam Seller',
};

function authValue(user: AuthUser | null): AuthContextValue {
  return {
    user,
    loading: false,
    isAdmin: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    register: vi.fn(),
    refresh: vi.fn(),
  };
}

function renderPage(path = '/market/l-1', state?: { notice?: string }) {
  const [pathname, search = ''] = path.split('?');
  return render(
    <MemoryRouter initialEntries={[{ pathname, search: search ? `?${search}` : '', state }]}>
      <Routes>
        <Route path="/market/:id" element={<ListingPage />} />
        <Route path="/market" element={<p>Marketplace</p>} />
        <Route path="/login" element={<p>Sign in page</p>} />
        <Route path="/register" element={<p>Register page</p>} />
        <Route path="/account/purchases" element={<p>Purchases page</p>} />
        <Route path="/account/listings" element={<p>My listings page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedUseAuth.mockReturnValue(authValue(null));
  mockedGetListing.mockResolvedValue(makeListing());
  mockedCreateOrder.mockResolvedValue({
    payments: { mode: 'recorded' },
    checkoutUrl: null,
    order: makeOrder(),
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ListingPage', () => {
  it('shows the real photos, condition, defects, seller and a sign-in prompt for signed-out buyers', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' })).toBeInTheDocument();
    expect(screen.getAllByText('Good').length).toBeGreaterThan(0);
    expect(screen.getByText('Small scratch on the top edge.')).toBeInTheDocument();
    expect(screen.getAllByText('iPhone 13').length).toBeGreaterThan(0);
    expect(screen.getByText('Sam Seller')).toBeInTheDocument();
    expect(screen.getByText(/On ReLoop since September 2026/)).toBeInTheDocument();
    expect(screen.getByAltText('iPhone 13 OLED screen photo 1')).toHaveAttribute(
      'src',
      '/api/images/img-1',
    );
    expect(screen.getByRole('link', { name: 'Sign in to buy' })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/market/l-1')}`,
    );
    expect(screen.queryByRole('button', { name: /^Buy for/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/market/l-1')}`,
    );
  });

  it('requires a delivery address for postage and places a recorded order for collection', async () => {
    mockedUseAuth.mockReturnValue(authValue(BUYER));
    renderPage();

    const buyButton = await screen.findByRole('button', { name: 'Buy for £85' });
    fireEvent.click(screen.getByLabelText(/Tracked UK postage/i));
    expect(screen.getByRole('button', { name: 'Buy for £88.49' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Buy for £88.49' }));
    expect(screen.getAllByText('Enter the address where the part is kept').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter a valid postcode').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Delivery address')).toHaveAttribute('aria-invalid', 'true');
    expect(mockedCreateOrder).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText(/Collect from the ReLoop London studio/i));
    expect(screen.queryByLabelText('Delivery address')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Buy for £85' }));

    await waitFor(() =>
      expect(mockedCreateOrder).toHaveBeenCalledWith({
        listingId: 'l-1',
        fulfilment: 'collection',
        addressLine: '',
        postcode: '',
      }),
    );
    expect(
      await screen.findByText('Pay on collection — an admin will mark this paid.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('OR-1234ABCD').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Go to your purchases dashboard' })).toHaveAttribute(
      'href',
      '/account/purchases?order=ord-1',
    );
    expect(buyButton).not.toBeInTheDocument();
  });

  it('sends the postage address when buying with tracked postage', async () => {
    mockedUseAuth.mockReturnValue(authValue(BUYER));
    mockedCreateOrder.mockResolvedValue({
      payments: { mode: 'recorded' },
      checkoutUrl: null,
      order: makeOrder({
        fulfilment: 'postage',
        address: { addressLine: '12 Example Road', postcode: 'E1 6AN' },
        amount: { itemPence: 8500, postagePence: 349, totalPence: 8849, currency: 'GBP' },
      }),
    });
    renderPage();

    await screen.findByRole('button', { name: 'Buy for £85' });
    fireEvent.click(screen.getByLabelText(/Tracked UK postage/i));
    fireEvent.change(screen.getByLabelText('Delivery address'), {
      target: { value: '12 Example Road' },
    });
    fireEvent.change(screen.getByLabelText('Postcode'), { target: { value: 'E1 6AN' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buy for £88.49' }));

    await waitFor(() =>
      expect(mockedCreateOrder).toHaveBeenCalledWith({
        listingId: 'l-1',
        fulfilment: 'postage',
        addressLine: '12 Example Road',
        postcode: 'E1 6AN',
      }),
    );
    expect(await screen.findByText(/is reserved for you/)).toBeInTheDocument();
    expect(screen.getAllByText('OR-1234ABCD').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/£88\.49/).length).toBeGreaterThan(0);
  });

  it('surfaces a 409 conflict and refreshes the listing', async () => {
    mockedUseAuth.mockReturnValue(authValue(BUYER));
    mockedCreateOrder.mockRejectedValue(
      new ApiError('This listing is no longer available to buy.', 409, 'invalid_transition'),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Buy for £85' }));

    expect(
      await screen.findByText('This listing is no longer available to buy.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(mockedGetListing).toHaveBeenCalledTimes(2));
  });

  it('prevents the seller from buying their own listing', async () => {
    mockedUseAuth.mockReturnValue(authValue(SELLER));
    renderPage();

    expect(await screen.findByText(/This is your listing\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Buy for/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage your listings' })).toHaveAttribute(
      'href',
      '/account/listings',
    );
  });

  it('explains when a listing is reserved or sold instead of showing the buy form', async () => {
    mockedGetListing.mockResolvedValueOnce(makeListing({ status: 'reserved' }));
    const first = renderPage();
    expect(await screen.findByText(/reserved while a buyer pays/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Buy for/ })).not.toBeInTheDocument();
    first.unmount();

    mockedGetListing.mockResolvedValueOnce(makeListing({ status: 'sold' }));
    renderPage();
    expect(await screen.findByText(/has been sold and is no longer available/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Buy for/ })).not.toBeInTheDocument();
  });

  it('lets a signed-in buyer report a listing and validates the report form', async () => {
    mockedUseAuth.mockReturnValue(authValue(BUYER));
    mockedReportListing.mockResolvedValue({
      id: 'rep-1',
      targetType: 'listing',
      targetId: 'l-1',
      reporterId: 'u-buyer',
      reason: 'misleading',
      details: 'The photo is not the actual part.',
      status: 'open',
      createdAt: '2026-12-24T11:00:00.000Z',
      resolvedBy: null,
      resolvedAt: null,
      resolution: null,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Report this listing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    expect(screen.getAllByText('Choose a reason for the report').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Add at least 5 characters of detail').length).toBeGreaterThan(0);
    expect(mockedReportListing).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Reason for reporting'), {
      target: { value: 'misleading' },
    });
    fireEvent.change(screen.getByLabelText('What is wrong with this listing?'), {
      target: { value: 'The photo is not the actual part.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }));

    await waitFor(() =>
      expect(mockedReportListing).toHaveBeenCalledWith('l-1', {
        reason: 'misleading',
        details: 'The photo is not the actual part.',
      }),
    );
    expect(
      await screen.findByText('Thanks — our moderators will review this report.'),
    ).toBeInTheDocument();
  });

  it('shows a not-found state for removed or unknown listings', async () => {
    mockedGetListing.mockRejectedValue(new ApiError("We couldn't find that listing.", 404, 'not_found'));
    renderPage('/market/l-missing');

    expect(await screen.findByText("We couldn't find that listing")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse used parts' })).toHaveAttribute(
      'href',
      '/market',
    );
  });

  it('retries after a loading error', async () => {
    mockedGetListing.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(makeListing());
    renderPage();

    expect(await screen.findByText(/We could not load this listing/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    expect(
      await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' }),
    ).toBeInTheDocument();
    expect(mockedGetListing).toHaveBeenCalledTimes(2);
  });

  it('handles Stripe and cancellation return notices plus navigation notices', async () => {
    const first = renderPage('/market/l-1?paid=1');
    expect(await screen.findByText(/Payment received\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to your purchases dashboard' })).toHaveAttribute(
      'href',
      '/account/purchases',
    );
    first.unmount();

    const second = renderPage('/market/l-1?cancelled=1');
    expect(
      await screen.findByText(/Payment was cancelled\. Nothing has been charged/),
    ).toBeInTheDocument();
    second.unmount();

    renderPage('/market/l-1', { notice: 'Listing "iPhone 13 OLED screen" is live on the used parts marketplace.' });
    expect(
      await screen.findByText('Listing "iPhone 13 OLED screen" is live on the used parts marketplace.'),
    ).toBeInTheDocument();
  });
});

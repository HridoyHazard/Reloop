// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MarketPage } from './MarketPage';
import { ApiError } from '../../lib/api';
import {
  createSavedSearch,
  deleteSavedSearch,
  getMarketFacets,
  listListings,
  listSavedSearches,
} from '../../lib/api-market';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/api-account';
import { useAuth, type AuthContextValue } from '../../lib/auth';
import type {
  AuthUser,
  Listing,
  ListingPageMeta,
  MarketFacets,
  NotificationItem,
  SavedSearch,
} from '../../types';

vi.mock('../../lib/api-market', () => ({
  listListings: vi.fn(),
  getMarketFacets: vi.fn(),
  getListing: vi.fn(),
  listMyListings: vi.fn(),
  createListing: vi.fn(),
  updateListing: vi.fn(),
  removeListing: vi.fn(),
  reportListing: vi.fn(),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
  listSavedSearches: vi.fn(),
  createSavedSearch: vi.fn(),
  deleteSavedSearch: vi.fn(),
}));

vi.mock('../../lib/api-account', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));

vi.mock('../../lib/auth', () => ({
  useAuth: vi.fn(),
}));

const mockedListListings = vi.mocked(listListings);
const mockedGetMarketFacets = vi.mocked(getMarketFacets);
const mockedListSavedSearches = vi.mocked(listSavedSearches);
const mockedCreateSavedSearch = vi.mocked(createSavedSearch);
const mockedDeleteSavedSearch = vi.mocked(deleteSavedSearch);
const mockedListNotifications = vi.mocked(listNotifications);
const mockedMarkNotificationRead = vi.mocked(markNotificationRead);
const mockedMarkAllNotificationsRead = vi.mocked(markAllNotificationsRead);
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

const SIGNED_OUT: AuthContextValue = {
  user: null,
  loading: false,
  isAdmin: false,
  signIn: vi.fn(),
  signOut: vi.fn(),
  register: vi.fn(),
  refresh: vi.fn(),
};

const SIGNED_IN: AuthContextValue = {
  ...SIGNED_OUT,
  user: BUYER,
};

const FACETS: MarketFacets = {
  categories: ['phone', 'laptop', 'tablet', 'other'],
  conditions: ['like-new', 'good', 'fair', 'for-parts'],
  brands: ['Apple', 'Samsung'],
  models: ['Galaxy S22', 'iPhone 13'],
  priceRange: { minPence: 1500, maxPence: 45000 },
};

const LISTING: Listing = {
  id: 'l-1',
  sellerId: 'u-seller',
  title: 'iPhone 13 OLED screen',
  description: 'Genuine pull, tested before removal.',
  defects: 'Small scratch on the top edge.',
  compatibility: 'iPhone 13',
  category: 'phone',
  brand: 'Apple',
  model: 'iPhone 13',
  condition: 'good',
  pricePence: 8500,
  imageIds: ['img-1'],
  status: 'active',
  moderation: { state: 'none', reason: null, by: null, at: null },
  views: 3,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  publishedAt: '2026-12-20T10:00:00.000Z',
  seller: {
    id: 'u-seller',
    displayName: 'Sam Seller',
    memberSince: '2026-09-01T00:00:00.000Z',
    studentStatus: 'verified',
  },
};

const SAVED_SEARCH: SavedSearch = {
  id: 's-existing',
  filters: { category: 'phone', maxPrice: 20000 },
  summary: 'Phones · Up to £200',
  createdAt: '2026-12-21T09:00:00.000Z',
};

const NOTIFICATION: NotificationItem = {
  id: 'n-1',
  userId: BUYER.id,
  type: 'saved_search_match',
  title: 'A new part matches your saved search',
  body: '"iPhone 13 OLED screen" (£85) matches your saved search "Phones · Up to £200" and is now live on the used parts marketplace.',
  link: '/market/l-1',
  readAt: null,
  createdAt: '2026-12-23T12:00:00.000Z',
};

function page(
  listings: Listing[],
  meta: Partial<ListingPageMeta> = {},
): { listings: Listing[]; meta: ListingPageMeta } {
  return {
    listings,
    meta: {
      total: listings.length,
      page: 1,
      perPage: 12,
      totalPages: 1,
      ...meta,
    },
  };
}

function renderPage(path = '/market') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/market" element={<MarketPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function openFilters() {
  fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedListListings.mockResolvedValue(page([LISTING]));
  mockedGetMarketFacets.mockResolvedValue(FACETS);
  mockedListSavedSearches.mockResolvedValue([]);
  mockedListNotifications.mockResolvedValue([]);
  mockedCreateSavedSearch.mockResolvedValue(SAVED_SEARCH);
  mockedDeleteSavedSearch.mockResolvedValue(undefined);
  mockedMarkNotificationRead.mockImplementation(async (id) => ({
    ...NOTIFICATION,
    id,
    readAt: '2026-12-24T09:00:00.000Z',
  }));
  mockedMarkAllNotificationsRead.mockResolvedValue(1);
  mockedUseAuth.mockReturnValue(SIGNED_OUT);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MarketPage', () => {
  it('sends URL filters to the API and renders active filter chips', async () => {
    renderPage(
      '/market?q=screen&category=phone&condition=good&brand=Apple&model=iPhone%2013&minPrice=5000&maxPrice=20000&sort=price-asc&page=2',
    );

    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    expect(mockedListListings).toHaveBeenCalledWith({
      q: 'screen',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      minPrice: 5000,
      maxPrice: 20000,
      sort: 'price-asc',
      page: 2,
    });

    expect(screen.getByText('Search: screen')).toBeInTheDocument();
    expect(screen.getByText('Category: Phone')).toBeInTheDocument();
    expect(screen.getByText('Brand: Apple')).toBeInTheDocument();
    expect(screen.getByText('Model: iPhone 13')).toBeInTheDocument();
    expect(screen.getByText('Condition: Good')).toBeInTheDocument();
    expect(screen.getByText('Price: £50–£200')).toBeInTheDocument();

    // Signed-out visitors get a sign-in prompt instead of saved-search controls.
    const signIn = screen.getByRole('link', { name: 'Sign in to save' });
    expect(signIn).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/market?q=screen&category=phone&condition=good&brand=Apple&model=iPhone+13&minPrice=5000&maxPrice=20000&sort=price-asc&page=2')}`,
    );
    expect(mockedListSavedSearches).not.toHaveBeenCalled();
    expect(mockedListNotifications).not.toHaveBeenCalled();
  });

  it('updates the query when choosers, chips and clear-all are used', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    openFilters();

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'phone' } });
    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'phone' }),
      ),
    );
    expect(screen.getByText('Category: Phone')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Condition'), { target: { value: 'good' } });
    fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'Apple' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'iPhone 13' } });
    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith(
        expect.objectContaining({
          category: 'phone',
          condition: 'good',
          brand: 'Apple',
          model: 'iPhone 13',
        }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Condition: Good' }));
    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'phone', brand: 'Apple', model: 'iPhone 13' }),
      ),
    );
    expect(screen.queryByText('Condition: Good')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith({
        q: undefined,
        category: undefined,
        brand: undefined,
        model: undefined,
        condition: undefined,
        minPrice: undefined,
        maxPrice: undefined,
        sort: 'newest',
        page: 1,
      }),
    );
    expect(screen.queryByText('Category: Phone')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toHaveValue('');
    expect(screen.getByLabelText('Brand')).toHaveValue('');
  });

  it('validates pound price inputs before updating the query', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    openFilters();

    const min = screen.getByLabelText('Min price (£)');
    const max = screen.getByLabelText('Max price (£)');

    fireEvent.change(min, { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply price' }));
    expect(
      screen.getByText('Enter a minimum price like 50 or 129.99.'),
    ).toBeInTheDocument();
    expect(min).toHaveAttribute('aria-invalid', 'true');
    expect(mockedListListings).toHaveBeenCalledTimes(1);

    fireEvent.change(min, { target: { value: '100' } });
    fireEvent.change(max, { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply price' }));
    expect(
      screen.getByText('Maximum price must be at least the minimum price.'),
    ).toBeInTheDocument();
    expect(mockedListListings).toHaveBeenCalledTimes(1);

    fireEvent.change(min, { target: { value: '50' } });
    fireEvent.change(max, { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply price' }));

    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith(
        expect.objectContaining({ minPrice: 5000, maxPrice: 20000 }),
      ),
    );
    expect(screen.getByText('Price: £50–£200')).toBeInTheDocument();
    expect(
      screen.queryByText('Maximum price must be at least the minimum price.'),
    ).not.toBeInTheDocument();
  });

  it('shows specific empty states and recovers from list and facet errors', async () => {
    mockedListListings.mockResolvedValueOnce(page([]));
    const first = renderPage();
    expect(await screen.findByText('No used parts are listed yet')).toBeInTheDocument();
    first.unmount();

    mockedListListings.mockReset();
    mockedListListings
      .mockResolvedValueOnce(page([LISTING]))
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(page([LISTING]));
    mockedGetMarketFacets.mockReset();
    mockedGetMarketFacets
      .mockRejectedValueOnce(new Error('facets down'))
      .mockResolvedValue(FACETS);

    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    openFilters();
    expect(await screen.findByText(/Some filter options couldn't be loaded/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry filter options/i }));
    await waitFor(() => expect(mockedGetMarketFacets).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        screen.queryByText(/Some filter options couldn't be loaded/),
      ).not.toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'tablet' } });
    expect(await screen.findByText('No listings match those filters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
  });

  it('shows a loading state then retries a failed listing request', async () => {
    let resolveFirst!: (value: ReturnType<typeof page>) => void;
    mockedListListings.mockReset();
    mockedListListings
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
      )
      .mockRejectedValueOnce(new ApiError('Marketplace is temporarily unavailable.', 503, 'unavailable'))
      .mockResolvedValueOnce(page([LISTING]));

    renderPage();
    expect(screen.getByText('Loading results…')).toBeInTheDocument();
    expect(screen.getByText('Loading listings')).toBeInTheDocument();
    resolveFirst(page([]));
    expect(await screen.findByText('No used parts are listed yet')).toBeInTheDocument();

    // A URL change triggers the second (failing) request.
    openFilters();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'phone' } });
    expect(await screen.findByText('Marketplace is temporarily unavailable.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    expect(mockedListListings).toHaveBeenCalledTimes(3);
  });

  it('sorts, paginates and resets to the first page when sorting changes', async () => {
    mockedListListings.mockReset();
    mockedListListings
      .mockResolvedValueOnce(page([LISTING], { page: 1, total: 13, totalPages: 2, perPage: 12 }))
      .mockResolvedValueOnce(page([LISTING], { page: 2, total: 13, totalPages: 2, perPage: 12 }))
      .mockResolvedValueOnce(page([LISTING], { page: 1, total: 13, totalPages: 2, perPage: 12 }));

    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })),
    );
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sort listings'), { target: { value: 'price-desc' } });
    await waitFor(() =>
      expect(mockedListListings).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: 'price-desc', page: 1 }),
      ),
    );
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('saves, links to and deletes saved searches for signed-in buyers', async () => {
    mockedUseAuth.mockReturnValue(SIGNED_IN);
    mockedListSavedSearches.mockResolvedValue([SAVED_SEARCH]);
    mockedCreateSavedSearch.mockResolvedValue({
      id: 's-new',
      filters: { category: 'phone' },
      summary: 'Phones',
      createdAt: '2026-12-24T09:00:00.000Z',
    });

    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    expect(await screen.findByText('Phones · Up to £200')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View matches for Phones · Up to £200' })).toHaveAttribute(
      'href',
      '/market?category=phone&maxPrice=20000',
    );

    const saveButton = screen.getByRole('button', { name: 'Save this search' });
    expect(saveButton).toBeDisabled();
    expect(screen.getByText('Choose at least one filter to save this search.')).toBeInTheDocument();

    openFilters();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'phone' } });
    await waitFor(() => expect(saveButton).toBeEnabled());

    fireEvent.click(saveButton);
    await waitFor(() => expect(mockedCreateSavedSearch).toHaveBeenCalledWith({ category: 'phone' }));
    expect(
      await screen.findByText("Saved search: Phones. We'll alert you when a matching part is listed."),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View matches for Phones' })).toHaveAttribute(
      'href',
      '/market?category=phone',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete saved search: Phones' }));
    await waitFor(() => expect(mockedDeleteSavedSearch).toHaveBeenCalledWith('s-new'));
    expect(await screen.findByText('Saved search removed.')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'View matches for Phones' }),
    ).not.toBeInTheDocument();
    // The previously saved search is untouched.
    expect(screen.getByText('Phones · Up to £200')).toBeInTheDocument();
  });

  it('surfaces saved-search API errors and recovers from panel load failures', async () => {
    mockedUseAuth.mockReturnValue(SIGNED_IN);
    mockedListSavedSearches
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([]);
    mockedListNotifications
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([]);

    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    expect(
      await screen.findByText("We couldn't load your saved searches. Please try again."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("We couldn't load your price alerts. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Try again/i })).toHaveLength(2);

    // First retry re-runs the saved-search request only.
    fireEvent.click(screen.getAllByRole('button', { name: /Try again/i })[0]);
    expect(await screen.findByText(/No saved searches yet/)).toBeInTheDocument();
    expect(mockedListSavedSearches).toHaveBeenCalledTimes(2);
    expect(mockedListNotifications).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    expect(await screen.findByText(/No alerts yet/)).toBeInTheDocument();
    expect(mockedListNotifications).toHaveBeenCalledTimes(2);

    openFilters();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'phone' } });
    mockedCreateSavedSearch.mockRejectedValueOnce(
      new ApiError(
        'You can save up to 20 searches. Delete one before adding another.',
        409,
        'saved_search_limit',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save this search' }));
    expect(
      await screen.findByText('You can save up to 20 searches. Delete one before adding another.'),
    ).toBeInTheDocument();

    mockedCreateSavedSearch.mockRejectedValueOnce(
      new ApiError('Validation failed', 422, 'validation_error', [
        { field: 'filters', message: 'Choose at least one filter to save' },
      ]),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save this search' }));
    expect(await screen.findByText('Choose at least one filter to save')).toBeInTheDocument();
  });

  it('lists saved-search alerts, links to the listing and marks them read', async () => {
    mockedUseAuth.mockReturnValue(SIGNED_IN);
    const second: NotificationItem = {
      ...NOTIFICATION,
      id: 'n-2',
      title: 'A second part matches your saved search',
      body: 'Another listing matches.',
      link: '/market/l-2',
    };
    const unrelated: NotificationItem = {
      ...NOTIFICATION,
      id: 'n-3',
      type: 'tradein_submitted',
      title: 'Exchange request received',
      body: 'This belongs on the account notifications page, not in price alerts.',
      link: '/account/exchanges/1',
    };
    mockedListNotifications.mockResolvedValue([NOTIFICATION, second, unrelated]);
    mockedMarkNotificationRead.mockResolvedValue({
      ...NOTIFICATION,
      readAt: '2026-12-24T09:00:00.000Z',
    });
    mockedMarkAllNotificationsRead.mockResolvedValue(1);

    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED screen' });
    expect(await screen.findByText('A new part matches your saved search')).toBeInTheDocument();
    expect(screen.getByText('2 unread')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /View part: A new part matches your saved search/i }),
    ).toHaveAttribute('href', '/market/l-1');
    expect(screen.getByText(NOTIFICATION.body)).toBeInTheDocument();
    expect(screen.queryByText(unrelated.title)).not.toBeInTheDocument();
    expect(mockedListNotifications).toHaveBeenCalledWith('saved_search_match');

    fireEvent.click(
      screen.getByRole('button', { name: 'Mark "A new part matches your saved search" as read' }),
    );
    await waitFor(() => expect(mockedMarkNotificationRead).toHaveBeenCalledWith('n-1'));
    expect(await screen.findByText('1 unread')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Mark "A new part matches your saved search" as read' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() =>
      expect(mockedMarkAllNotificationsRead).toHaveBeenCalledWith('saved_search_match'),
    );
    expect(await screen.findByText('All caught up')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });
});

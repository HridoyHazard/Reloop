import { afterEach, describe, expect, it, vi } from 'vitest';
import * as accountApi from './api-account';
import * as exchangeApi from './api-exchange';
import * as marketApi from './api-market';
import * as ordersApi from './api-orders';

function envelope(data: unknown, meta?: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => (meta === undefined ? { data } : { data, meta }),
  };
}

function mockFetch(data: unknown, meta?: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(envelope(data, meta, status));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function calledUrl(fetchMock: ReturnType<typeof vi.fn>, index = 0): string {
  return String((fetchMock.mock.calls[index] as [string, RequestInit?])[0]);
}

function calledInit(fetchMock: ReturnType<typeof vi.fn>, index = 0): RequestInit {
  return ((fetchMock.mock.calls[index] as [string, RequestInit?])[1] ?? {}) as RequestInit;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('marketplace API client', () => {
  it('lists listings with filters and falls back to client meta when absent', async () => {
    const fetchMock = mockFetch(
      { listings: [{ id: 'l-1' }] },
      { total: 1, page: 2, perPage: 12, totalPages: 1 },
    );
    const result = await marketApi.listListings({
      q: 'screen',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      minPrice: 1000,
      maxPrice: 9000,
      sort: 'price-asc',
      page: 2,
    });

    expect(calledUrl(fetchMock)).toBe(
      '/api/market/listings?q=screen&category=phone&brand=Apple&model=iPhone+13&condition=good&minPrice=1000&maxPrice=9000&sort=price-asc&page=2',
    );
    expect(calledInit(fetchMock).credentials).toBe('include');
    expect(result.meta).toEqual({ total: 1, page: 2, perPage: 12, totalPages: 1 });

    const fallbackMock = mockFetch({ listings: [] });
    const fallback = await marketApi.listListings({ q: '', category: undefined });
    expect(calledUrl(fallbackMock)).toBe('/api/market/listings');
    expect(fallback.meta).toEqual({ total: 0, page: 1, perPage: 0, totalPages: 1 });
  });

  it('wraps detail, mine, create, update, remove and report calls', async () => {
    const listing = { id: 'l-1', title: 'Screen' };
    let fetchMock = mockFetch({ listing });
    expect(await marketApi.getListing('l/1')).toEqual(listing);
    expect(calledUrl(fetchMock)).toBe('/api/market/listings/l%2F1');

    fetchMock = mockFetch({ listings: [listing] });
    expect(await marketApi.listMyListings()).toEqual([listing]);
    expect(calledUrl(fetchMock)).toBe('/api/market/listings/mine');

    fetchMock = mockFetch({ listing });
    expect(
      await marketApi.createListing({
        title: 'Screen',
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 13',
        condition: 'good',
        pricePence: 5000,
        description: 'A screen',
        defects: 'Scratched',
        imageIds: ['img-1'],
      }),
    ).toEqual(listing);
    expect(calledInit(fetchMock).method).toBe('POST');

    fetchMock = mockFetch({ listing });
    expect(await marketApi.updateListing('l-1', { title: 'New' })).toEqual(listing);
    expect(calledUrl(fetchMock)).toBe('/api/market/listings/l-1');
    expect(calledInit(fetchMock).method).toBe('PATCH');

    fetchMock = mockFetch(undefined, undefined, 204);
    await expect(marketApi.removeListing('l-1')).resolves.toBeUndefined();
    expect(calledInit(fetchMock).method).toBe('DELETE');

    fetchMock = mockFetch({ report: { id: 'rep-1' } });
    expect(await marketApi.reportListing('l-1', { reason: 'fraud', details: 'Fake photos' })).toEqual({
      id: 'rep-1',
    });
    expect(calledUrl(fetchMock)).toBe('/api/market/listings/l-1/report');
  });

  it('handles images, facets and saved searches', async () => {
    const image = { id: 'img-1' };
    const facets = { categories: ['phone'], conditions: [], brands: [], models: [], priceRange: null };
    let fetchMock = mockFetch(facets);
    expect(await marketApi.getMarketFacets()).toEqual(facets);
    expect(calledUrl(fetchMock)).toBe('/api/market/filters');

    fetchMock = mockFetch({ image });
    const file = new File(['abc'], 'photo.jpg', { type: 'image/jpeg' });
    expect(await marketApi.uploadImage(file, 'listing')).toEqual(image);
    expect(calledUrl(fetchMock)).toBe('/api/images');
    expect(calledInit(fetchMock).method).toBe('POST');
    expect(calledInit(fetchMock).body).toBeInstanceOf(FormData);

    fetchMock = mockFetch(undefined, undefined, 204);
    await expect(marketApi.deleteImage('img-1')).resolves.toBeUndefined();
    expect(calledUrl(fetchMock)).toBe('/api/images/img-1');

    fetchMock = mockFetch({ savedSearches: [{ id: 's-1' }] });
    expect(await marketApi.listSavedSearches()).toEqual([{ id: 's-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/saved-searches');

    fetchMock = mockFetch({ savedSearch: { id: 's-2' } });
    expect(await marketApi.createSavedSearch({ category: 'phone' })).toEqual({ id: 's-2' });
    expect(calledInit(fetchMock).method).toBe('POST');

    fetchMock = mockFetch(undefined, undefined, 204);
    await expect(marketApi.deleteSavedSearch('s/2')).resolves.toBeUndefined();
    expect(calledUrl(fetchMock)).toBe('/api/saved-searches/s%2F2');
  });
});

describe('orders and exchange API clients', () => {
  it('creates, lists, fetches, confirms and cancels orders', async () => {
    let fetchMock = mockFetch({ payments: { mode: 'recorded' }, checkoutUrl: null });
    expect(
      await ordersApi.createOrder({ listingId: 'l-1', fulfilment: 'collection' }),
    ).toEqual({ payments: { mode: 'recorded' }, checkoutUrl: null });
    expect(calledUrl(fetchMock)).toBe('/api/orders');
    expect(calledInit(fetchMock).method).toBe('POST');

    fetchMock = mockFetch({ orders: [{ id: 'o-1' }] });
    expect(await ordersApi.listOrders('seller')).toEqual([{ id: 'o-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/orders?role=seller');

    fetchMock = mockFetch({ order: { id: 'o-1' } });
    expect(await ordersApi.getOrder('o-1')).toEqual({ id: 'o-1' });
    expect(calledUrl(fetchMock)).toBe('/api/orders/o-1');

    fetchMock = mockFetch({ order: { id: 'o-1', status: 'completed' } });
    expect(await ordersApi.confirmOrderReceived('o-1')).toEqual({
      id: 'o-1',
      status: 'completed',
    });
    expect(calledUrl(fetchMock)).toBe('/api/orders/o-1/received');

    fetchMock = mockFetch({ order: { id: 'o-1', status: 'cancelled' } });
    expect(await ordersApi.cancelOrder('o-1')).toEqual({ id: 'o-1', status: 'cancelled' });
    expect(calledUrl(fetchMock)).toBe('/api/orders/o-1/cancel');
  });

  it('lists parts with and without filters and handles exchange requests', async () => {
    let fetchMock = mockFetch({ parts: [{ id: 'p-1' }] });
    expect(await exchangeApi.listParts()).toEqual([{ id: 'p-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/exchange/parts');

    fetchMock = mockFetch({ parts: [] });
    await exchangeApi.listParts({ category: 'phone', brand: 'Apple' });
    expect(calledUrl(fetchMock)).toBe('/api/exchange/parts?category=phone&brand=Apple');

    fetchMock = mockFetch({ part: { id: 'p-1' } });
    expect(await exchangeApi.getPart('iphone-13-oled-display')).toEqual({ id: 'p-1' });
    expect(calledUrl(fetchMock)).toBe('/api/exchange/parts/iphone-13-oled-display');

    fetchMock = mockFetch({ estimate: { estimatePence: 4100 } });
    expect(
      await exchangeApi.estimateTradeIn({
        category: 'phone',
        condition: 'good',
        ageMonths: 24,
        brand: 'Apple',
        partPricePence: 12900,
      }),
    ).toEqual({ estimatePence: 4100 });
    expect(calledUrl(fetchMock)).toBe('/api/exchange/estimates');

    fetchMock = mockFetch({ request: { id: 't-1' } });
    expect(
      await exchangeApi.createExchangeRequest({
        partSlug: 'iphone-13-oled-display',
        oldPart: { category: 'phone', brand: 'Apple', model: 'iPhone 11', condition: 'good', ageMonths: 24, defects: 'Scratches' },
        imageIds: ['img-1'],
        contact: { name: 'Ada', email: 'ada@ucl.ac.uk', phone: '07700900123' },
        fulfilment: 'collection',
      }),
    ).toEqual({ id: 't-1' });
    expect(calledInit(fetchMock).method).toBe('POST');

    mockFetch({ requests: [{ id: 't-1' }] });
    expect(await exchangeApi.listExchangeRequests()).toEqual([{ id: 't-1' }]);

    fetchMock = mockFetch({ request: { id: 't-1' } });
    expect(await exchangeApi.getExchangeRequest('t/1')).toEqual({ id: 't-1' });
    expect(calledUrl(fetchMock)).toBe('/api/exchange/requests/t%2F1');

    fetchMock = mockFetch(undefined, undefined, 204);
    await expect(exchangeApi.cancelExchangeRequest('t-1')).resolves.toBeUndefined();
    expect(calledUrl(fetchMock)).toBe('/api/exchange/requests/t-1/cancel');

    fetchMock = mockFetch({ payments: { mode: 'stripe' }, checkoutUrl: 'https://checkout.test' });
    expect(await exchangeApi.checkoutExchangeRequest('t-1')).toEqual({
      payments: { mode: 'stripe' },
      checkoutUrl: 'https://checkout.test',
    });
    expect(calledUrl(fetchMock)).toBe('/api/exchange/requests/t-1/checkout');
  });
});

describe('account and admin API client', () => {
  it('handles account summary, payments and notifications', async () => {
    let fetchMock = mockFetch({ summary: { exchanges: 1 } });
    expect(await accountApi.getAccountSummary()).toEqual({ exchanges: 1 });
    expect(calledUrl(fetchMock)).toBe('/api/account/summary');

    fetchMock = mockFetch({ payments: [{ id: 'pay-1' }] });
    expect(await accountApi.getAccountPayments()).toEqual([{ id: 'pay-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/account/payments');

    mockFetch({ notifications: [{ id: 'n-1' }] });
    expect(await accountApi.listNotifications()).toEqual([{ id: 'n-1' }]);
    mockFetch({ notifications: [{ id: 'n-2' }] });
    expect(await accountApi.listNotifications('saved_search_match')).toEqual([{ id: 'n-2' }]);

    fetchMock = mockFetch({ notification: { id: 'n-1', readAt: 'now' } });
    expect(await accountApi.markNotificationRead('n-1')).toEqual({ id: 'n-1', readAt: 'now' });
    expect(calledUrl(fetchMock)).toBe('/api/notifications/n-1/read');

    fetchMock = mockFetch({ updated: 2 });
    expect(await accountApi.markAllNotificationsRead()).toBe(2);
    expect(calledUrl(fetchMock)).toBe('/api/notifications/read-all');
    fetchMock = mockFetch({ updated: 1 });
    expect(await accountApi.markAllNotificationsRead('saved_search_match')).toBe(1);
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(options?.body).toBe(JSON.stringify({ type: 'saved_search_match' }));
  });

  it('handles admin trade-ins, listings, reports, orders, audit and users', async () => {
    let fetchMock = mockFetch({ requests: [{ id: 't-1' }] });
    expect(await accountApi.listAdminTradeIns()).toEqual([{ id: 't-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins');

    fetchMock = mockFetch({ requests: [] });
    await accountApi.listAdminTradeIns('pending');
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins?status=pending');

    fetchMock = mockFetch({ request: { id: 't-1' } });
    expect(await accountApi.getAdminTradeIn('t-1')).toEqual({ id: 't-1' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins/t-1');

    fetchMock = mockFetch({ request: { id: 't-1', status: 'under_review' } });
    expect(await accountApi.openAdminTradeIn('t-1')).toEqual({
      id: 't-1',
      status: 'under_review',
    });
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins/t-1/open');

    fetchMock = mockFetch({ request: { id: 't-1', status: 'approved' } });
    expect(
      await accountApi.assessTradeIn('t-1', { assessedValuePence: 4100, notes: 'Checked' }),
    ).toEqual({ id: 't-1', status: 'approved' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins/t-1/assess');

    fetchMock = mockFetch({ request: { id: 't-1', status: 'rejected' } });
    expect(await accountApi.rejectTradeIn('t-1', 'Unsafe')).toEqual({
      id: 't-1',
      status: 'rejected',
    });
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins/t-1/reject');

    fetchMock = mockFetch({ request: { id: 't-1', status: 'completed' } });
    expect(await accountApi.completeTradeIn('t-1')).toEqual({ id: 't-1', status: 'completed' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins/t-1/complete');

    fetchMock = mockFetch({ request: { id: 't-1', payment: { status: 'paid' } } });
    expect(await accountApi.markTradeInPaid('t-1')).toEqual({
      id: 't-1',
      payment: { status: 'paid' },
    });
    expect(calledUrl(fetchMock)).toBe('/api/admin/trade-ins/t-1/mark-paid');

    fetchMock = mockFetch({ listings: [{ id: 'l-1' }] });
    expect(await accountApi.listAdminListings()).toEqual([{ id: 'l-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/admin/listings');

    fetchMock = mockFetch({ listings: [] });
    await accountApi.listAdminListings('removed');
    expect(calledUrl(fetchMock)).toBe('/api/admin/listings?status=removed');

    fetchMock = mockFetch({ listing: { id: 'l-1' } });
    await expect(accountApi.removeAdminListing('l-1', 'Misleading')).resolves.toBeUndefined();
    expect(calledUrl(fetchMock)).toBe('/api/admin/listings/l-1/remove');

    fetchMock = mockFetch({ listing: { id: 'l-1' } });
    await expect(accountApi.restoreAdminListing('l-1')).resolves.toBeUndefined();
    expect(calledUrl(fetchMock)).toBe('/api/admin/listings/l-1/restore');

    fetchMock = mockFetch({ reports: [{ id: 'rep-1' }] });
    expect(await accountApi.listAdminReports()).toEqual([{ id: 'rep-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/admin/reports');

    fetchMock = mockFetch({ reports: [] });
    await accountApi.listAdminReports('open');
    expect(calledUrl(fetchMock)).toBe('/api/admin/reports?status=open');

    fetchMock = mockFetch({ report: { id: 'rep-1', status: 'actioned' } });
    expect(
      await accountApi.resolveAdminReport('rep-1', {
        resolution: 'actioned',
        note: 'Removed listing',
        removeListing: true,
      }),
    ).toEqual({ id: 'rep-1', status: 'actioned' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/reports/rep-1/resolve');

    fetchMock = mockFetch({ orders: [{ id: 'o-1' }] });
    expect(await accountApi.listAdminOrders()).toEqual([{ id: 'o-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/admin/orders');

    fetchMock = mockFetch({ orders: [] });
    await accountApi.listAdminOrders('paid');
    expect(calledUrl(fetchMock)).toBe('/api/admin/orders?status=paid');

    fetchMock = mockFetch({ order: { id: 'o-1', status: 'paid' } });
    expect(await accountApi.markAdminOrderPaid('o-1', 'Cash')).toEqual({
      id: 'o-1',
      status: 'paid',
    });
    expect(calledUrl(fetchMock)).toBe('/api/admin/orders/o-1/mark-paid');
    expect(JSON.parse(String(calledInit(fetchMock).body))).toEqual({ note: 'Cash' });

    fetchMock = mockFetch({ order: { id: 'o-1' } });
    await accountApi.markAdminOrderPaid('o-1');
    expect(JSON.parse(String(calledInit(fetchMock).body))).toEqual({ note: '' });

    fetchMock = mockFetch({ entries: [{ id: 'aud-1' }] });
    expect(await accountApi.listAdminAudit()).toEqual([{ id: 'aud-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/admin/audit');

    fetchMock = mockFetch({ users: [{ id: 'u-1' }] });
    expect(await accountApi.listAdminUsers()).toEqual([{ id: 'u-1' }]);
    expect(calledUrl(fetchMock)).toBe('/api/admin/users');

    fetchMock = mockFetch({ users: [] });
    await accountApi.listAdminUsers({ status: 'suspended', q: 'ada lovelace' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/users?status=suspended&q=ada+lovelace');

    fetchMock = mockFetch({ user: { id: 'u-1', status: 'suspended' } });
    expect(await accountApi.suspendAdminUser('u-1')).toEqual({ id: 'u-1', status: 'suspended' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/users/u-1/suspend');

    fetchMock = mockFetch({ user: { id: 'u-1', status: 'active' } });
    expect(await accountApi.restoreAdminUser('u-1')).toEqual({ id: 'u-1', status: 'active' });
    expect(calledUrl(fetchMock)).toBe('/api/admin/users/u-1/restore');
  });
});

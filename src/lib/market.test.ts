import { describe, expect, it } from 'vitest';
import {
  hasBrowseFilters,
  listingQueryFromParams,
  loginNextForMarket,
  parseMarketSort,
  parsePageParam,
  parsePenceParam,
  parsePriceInputs,
  penceToPoundsInput,
  priceFilterLabel,
  savedSearchFiltersFromQuery,
  savedSearchHref,
} from './market';

describe('market URL helpers', () => {
  it('parses every valid browse parameter from the URL', () => {
    const params = new URLSearchParams(
      'q=screen&category=laptop&brand=Apple&model=MacBook%20Air&condition=good&minPrice=5000&maxPrice=15000&sort=price-asc&page=3',
    );

    expect(listingQueryFromParams(params)).toEqual({
      q: 'screen',
      category: 'laptop',
      brand: 'Apple',
      model: 'MacBook Air',
      condition: 'good',
      minPrice: 5000,
      maxPrice: 15000,
      sort: 'price-asc',
      page: 3,
    });
  });

  it('ignores invalid values and returns safe defaults', () => {
    const params = new URLSearchParams(
      'q=%20%20&category=toaster&condition=broken&minPrice=abc&maxPrice=9999999&sort=random&page=-2',
    );

    expect(listingQueryFromParams(params)).toEqual({
      q: undefined,
      category: undefined,
      brand: undefined,
      model: undefined,
      condition: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      sort: 'newest',
      page: 1,
    });
  });

  it('drops an inverted maximum price but keeps the valid minimum', () => {
    const query = listingQueryFromParams(new URLSearchParams('minPrice=10000&maxPrice=5000'));
    expect(query.minPrice).toBe(10000);
    expect(query.maxPrice).toBeUndefined();
  });

  it('clamps text, brand and model params to their limits and validates primitives', () => {
    const long = 'x'.repeat(150);
    const query = listingQueryFromParams(
      new URLSearchParams({
        q: long,
        brand: 'b'.repeat(60),
        model: 'm'.repeat(120),
        sort: 'price-desc',
        page: '4',
      }),
    );

    expect(query.q).toHaveLength(100);
    expect(query.brand).toHaveLength(40);
    expect(query.model).toHaveLength(80);
    expect(query.sort).toBe('price-desc');
    expect(query.page).toBe(4);
    expect(parseMarketSort('price-asc')).toBe('price-asc');
    expect(parseMarketSort(null)).toBe('newest');
    expect(parsePageParam('0')).toBe(1);
    expect(parsePageParam('abc')).toBe(1);
    expect(parsePageParam('2')).toBe(2);
    expect(parsePenceParam('5000')).toBe(5000);
    expect(parsePenceParam('0')).toBe(0);
    expect(parsePenceParam('-5')).toBeUndefined();
    expect(parsePenceParam('500000')).toBeUndefined();
  });

  it('builds saved-search payloads without sort or page', () => {
    const query = listingQueryFromParams(
      new URLSearchParams('category=phone&brand=Apple&condition=good&maxPrice=20000&q=battery&sort=price-desc&page=2'),
    );
    const filters = savedSearchFiltersFromQuery(query);

    expect(filters).toEqual({
      category: 'phone',
      brand: 'Apple',
      condition: 'good',
      maxPrice: 20000,
      q: 'battery',
    });
    expect(hasBrowseFilters(query)).toBe(true);
    expect(hasBrowseFilters({ sort: 'newest', page: 2 })).toBe(false);
  });

  it('serialises saved-search filters back into a public marketplace URL', () => {
    expect(savedSearchHref({})).toBe('/market');
    expect(
      savedSearchHref({
        category: 'laptop',
        brand: 'Apple',
        model: 'MacBook Air',
        condition: 'like-new',
        minPrice: 5000,
        maxPrice: 20000,
        q: 'battery',
      }),
    ).toBe(
      '/market?q=battery&category=laptop&brand=Apple&model=MacBook+Air&condition=like-new&minPrice=5000&maxPrice=20000',
    );
  });

  it('converts pence to pound inputs and validates pound text fields', () => {
    expect(penceToPoundsInput(undefined)).toBe('');
    expect(penceToPoundsInput(20000)).toBe('200');
    expect(penceToPoundsInput(12999)).toBe('129.99');

    expect(parsePriceInputs('', '')).toEqual({
      ok: true,
      minPrice: undefined,
      maxPrice: undefined,
    });
    expect(parsePriceInputs('50', '129.99')).toEqual({
      ok: true,
      minPrice: 5000,
      maxPrice: 12999,
    });
    expect(parsePriceInputs('abc', '')).toEqual({
      ok: false,
      message: 'Enter a minimum price like 50 or 129.99.',
    });
    expect(parsePriceInputs('', '1,2')).toMatchObject({ ok: false });
    expect(parsePriceInputs('', '2000.01')).toEqual({
      ok: false,
      message: 'Maximum price must be £2,000 or less.',
    });
    expect(parsePriceInputs('100', '50')).toEqual({
      ok: false,
      message: 'Maximum price must be at least the minimum price.',
    });
  });

  it('labels price filters and builds a safe login return path', () => {
    expect(priceFilterLabel(undefined, undefined)).toBeNull();
    expect(priceFilterLabel(5000, undefined)).toBe('Price: from £50');
    expect(priceFilterLabel(undefined, 20000)).toBe('Price: up to £200');
    expect(priceFilterLabel(5000, 20000)).toBe('Price: £50–£200');

    expect(loginNextForMarket('/market', new URLSearchParams())).toBe('/market');
    expect(loginNextForMarket('/market', new URLSearchParams('category=phone&page=2'))).toBe(
      '/market?category=phone&page=2',
    );
  });
});

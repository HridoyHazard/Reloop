import { describe, expect, it } from 'vitest';
import {
  SAVED_SEARCH_LIMIT,
  cleanSavedSearchFilters,
  describeSavedSearch,
  hasSavedSearchFilters,
  savedSearchMatchesListing,
} from './saved-searches.js';

const listing = {
  title: 'iPhone 13 OLED screen assembly',
  description: 'Genuine pull with no dead pixels.',
  category: 'phone',
  brand: 'Apple',
  model: 'iPhone 13',
  condition: 'good',
  pricePence: 8500,
  status: 'active',
};

describe('cleanSavedSearchFilters', () => {
  it('keeps only filter fields, trims text and drops empty values', () => {
    expect(
      cleanSavedSearchFilters({
        category: ' phone ',
        brand: ' Apple ',
        model: '',
        condition: 'good',
        minPrice: 1000,
        maxPrice: 9000,
        q: '  screen ',
        sort: 'price-asc',
        page: 2,
      }),
    ).toEqual({
      category: 'phone',
      brand: 'Apple',
      condition: 'good',
      minPrice: 1000,
      maxPrice: 9000,
      q: 'screen',
    });
  });

  it('returns an empty object for missing input', () => {
    expect(cleanSavedSearchFilters(undefined)).toEqual({});
    expect(hasSavedSearchFilters(cleanSavedSearchFilters({ q: '   ' }))).toBe(false);
    expect(hasSavedSearchFilters(cleanSavedSearchFilters({ category: 'phone' }))).toBe(true);
  });
});

describe('savedSearchMatchesListing', () => {
  it('matches everything when no filters are set', () => {
    expect(savedSearchMatchesListing({}, listing)).toBe(true);
  });

  it('matches category, condition and price range', () => {
    expect(savedSearchMatchesListing({ category: 'phone' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ category: 'laptop' }, listing)).toBe(false);
    expect(savedSearchMatchesListing({ condition: 'good' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ condition: 'fair' }, listing)).toBe(false);
    expect(savedSearchMatchesListing({ minPrice: 8500, maxPrice: 8500 }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ minPrice: 8501 }, listing)).toBe(false);
    expect(savedSearchMatchesListing({ maxPrice: 8499 }, listing)).toBe(false);
  });

  it('matches brand and model case-insensitively', () => {
    expect(savedSearchMatchesListing({ brand: 'apple' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ brand: 'samsung' }, listing)).toBe(false);
    expect(savedSearchMatchesListing({ model: 'IPHONE 13' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ model: 'iPhone 14' }, listing)).toBe(false);
  });

  it('matches search text across title, description, brand and model', () => {
    expect(savedSearchMatchesListing({ q: 'screen' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ q: 'dead pixels' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ q: 'apple' }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ q: 'battery' }, listing)).toBe(false);
  });

  it('requires every supplied filter to match', () => {
    expect(savedSearchMatchesListing({ category: 'phone', q: 'screen', maxPrice: 9000 }, listing)).toBe(true);
    expect(savedSearchMatchesListing({ category: 'phone', q: 'battery' }, listing)).toBe(false);
  });

  it('rejects missing listings safely', () => {
    expect(savedSearchMatchesListing({}, null)).toBe(false);
  });

  it('exposes a sensible saved-search cap', () => {
    expect(SAVED_SEARCH_LIMIT).toBe(20);
  });
});

describe('describeSavedSearch', () => {
  it('summarises every filter for a saved-search card', () => {
    expect(
      describeSavedSearch({
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 13',
        condition: 'good',
        minPrice: 2000,
        maxPrice: 10000,
        q: 'screen',
      }),
    ).toBe('Phones · Apple · iPhone 13 · Good · £20–£100 · “screen”');
  });

  it('renders one-sided price bounds and a fallback for empty filters', () => {
    expect(describeSavedSearch({ minPrice: 2500 })).toBe('From £25');
    expect(describeSavedSearch({ maxPrice: 5050 })).toBe('Up to £50.50');
    expect(describeSavedSearch({})).toBe('All used parts');
  });
});

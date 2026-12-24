/**
 * Marketplace URL and filter helpers shared by the browse page, saved-search
 * panel and tests. URL parameters are the single source of truth for browse
 * filters; prices stay in integer pence everywhere except the pound inputs.
 */
import { formatMoney, poundsToPence } from './money';
import type {
  ListingQuery,
  MarketSort,
  PartCategory,
  PartCondition,
  SavedSearchFilters,
} from '../types';

export const MARKET_SORTS: MarketSort[] = ['newest', 'price-asc', 'price-desc'];

export const MARKET_SORT_OPTIONS: Array<{ value: MarketSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
];

export const MARKET_CATEGORIES: PartCategory[] = ['phone', 'laptop', 'tablet', 'other'];

export const MARKET_CONDITIONS: PartCondition[] = ['like-new', 'good', 'fair', 'for-parts'];

export const LISTING_PRICE_MAX_PENCE = 200000;
export const SEARCH_TEXT_MAX_LENGTH = 100;
export const BRAND_MAX_LENGTH = 40;
export const MODEL_MAX_LENGTH = 80;

export type MarketBrowseQuery = ListingQuery & { sort: MarketSort; page: number };

export function parseMarketSort(value: string | null | undefined): MarketSort {
  return MARKET_SORTS.includes(value as MarketSort) ? (value as MarketSort) : 'newest';
}

export function parsePageParam(value: string | null | undefined): number {
  if (!value || !/^\d+$/.test(value.trim())) return 1;
  const page = Number(value.trim());
  return Number.isSafeInteger(page) && page >= 1 ? Math.min(page, 100000) : 1;
}

export function parsePenceParam(value: string | null | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value.trim())) return undefined;
  const pence = Number(value.trim());
  if (!Number.isSafeInteger(pence) || pence < 0 || pence > LISTING_PRICE_MAX_PENCE) return undefined;
  return pence;
}

function cleanText(value: string | null | undefined, maxLength: number): string | undefined {
  const cleaned = (value ?? '').trim().slice(0, maxLength);
  return cleaned || undefined;
}

/** Parses browse URL params into the exact query sent to `GET /api/market/listings`. */
export function listingQueryFromParams(params: URLSearchParams): MarketBrowseQuery {
  const category = params.get('category') ?? '';
  const condition = params.get('condition') ?? '';
  const minPrice = parsePenceParam(params.get('minPrice'));
  let maxPrice = parsePenceParam(params.get('maxPrice'));
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    maxPrice = undefined;
  }

  return {
    q: cleanText(params.get('q'), SEARCH_TEXT_MAX_LENGTH),
    category: MARKET_CATEGORIES.includes(category as PartCategory) ? category : undefined,
    brand: cleanText(params.get('brand'), BRAND_MAX_LENGTH),
    model: cleanText(params.get('model'), MODEL_MAX_LENGTH),
    condition: MARKET_CONDITIONS.includes(condition as PartCondition) ? condition : undefined,
    minPrice,
    maxPrice,
    sort: parseMarketSort(params.get('sort')),
    page: parsePageParam(params.get('page')),
  };
}

/** The saved-search payload for the current browse filters (never sort or page). */
export function savedSearchFiltersFromQuery(query: MarketBrowseQuery): SavedSearchFilters {
  const filters: SavedSearchFilters = {};
  if (query.category) filters.category = query.category as PartCategory;
  if (query.brand) filters.brand = query.brand;
  if (query.model) filters.model = query.model;
  if (query.condition) filters.condition = query.condition as PartCondition;
  if (query.minPrice !== undefined) filters.minPrice = query.minPrice;
  if (query.maxPrice !== undefined) filters.maxPrice = query.maxPrice;
  if (query.q) filters.q = query.q;
  return filters;
}

export function hasBrowseFilters(query: ListingQuery): boolean {
  return Boolean(
    query.q ||
      query.category ||
      query.brand ||
      query.model ||
      query.condition ||
      query.minPrice !== undefined ||
      query.maxPrice !== undefined,
  );
}

/** Builds the public marketplace URL for a set of stored filters. */
export function savedSearchHref(filters: SavedSearchFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.category) params.set('category', filters.category);
  if (filters.brand) params.set('brand', filters.brand);
  if (filters.model) params.set('model', filters.model);
  if (filters.condition) params.set('condition', filters.condition);
  if (filters.minPrice !== undefined) params.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set('maxPrice', String(filters.maxPrice));
  const qs = params.toString();
  return qs ? `/market?${qs}` : '/market';
}

/** Formats pence for a price text input without the currency symbol. */
export function penceToPoundsInput(pence: number | undefined): string {
  if (pence === undefined) return '';
  return pence % 100 === 0 ? String(pence / 100) : (pence / 100).toFixed(2);
}

export interface PriceInputResult {
  ok: boolean;
  minPrice?: number;
  maxPrice?: number;
  message?: string;
}

/**
 * Validates the two pound text inputs and converts them to integer pence.
 * Blank inputs clear the bound; malformed values never reach the API.
 */
export function parsePriceInputs(minText: string, maxText: string): PriceInputResult {
  let minPrice: number | undefined;
  let maxPrice: number | undefined;

  if (minText.trim()) {
    const parsed = poundsToPence(minText);
    if (parsed === null) {
      return { ok: false, message: 'Enter a minimum price like 50 or 129.99.' };
    }
    if (parsed > LISTING_PRICE_MAX_PENCE) {
      return { ok: false, message: `Minimum price must be ${formatMoney(LISTING_PRICE_MAX_PENCE)} or less.` };
    }
    minPrice = parsed;
  }

  if (maxText.trim()) {
    const parsed = poundsToPence(maxText);
    if (parsed === null) {
      return { ok: false, message: 'Enter a maximum price like 50 or 129.99.' };
    }
    if (parsed > LISTING_PRICE_MAX_PENCE) {
      return { ok: false, message: `Maximum price must be ${formatMoney(LISTING_PRICE_MAX_PENCE)} or less.` };
    }
    maxPrice = parsed;
  }

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return { ok: false, message: 'Maximum price must be at least the minimum price.' };
  }

  return { ok: true, minPrice, maxPrice };
}

/** Human chip label for the price bounds, or null when neither is set. */
export function priceFilterLabel(minPrice?: number, maxPrice?: number): string | null {
  if (minPrice === undefined && maxPrice === undefined) return null;
  if (minPrice !== undefined && maxPrice !== undefined) {
    return `Price: ${formatMoney(minPrice)}–${formatMoney(maxPrice)}`;
  }
  if (minPrice !== undefined) return `Price: from ${formatMoney(minPrice)}`;
  return `Price: up to ${formatMoney(maxPrice as number)}`;
}

/** Builds the `next` path a signed-out buyer returns to after signing in. */
export function loginNextForMarket(pathname: string, params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

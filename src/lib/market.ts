/**
 * Marketplace URL and filter helpers shared by the browse page, saved-search
 * panel and tests. URL parameters are the single source of truth for browse
 * filters; prices stay in integer pence everywhere except the pound inputs.
 */
import { formatMoney, poundsToPence } from './money';
import type {
  FieldError,
  ListingQuery,
  ListingStatus,
  MarketSort,
  PartCategory,
  PartCondition,
  ReportReason,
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

/* ==========================================================================
   Listing form, status and moderation helpers
   ========================================================================== */

export const LISTING_PRICE_MIN_PENCE = 100;

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  reserved: 'Reserved',
  sold: 'Sold',
  removed: 'Removed',
};

const LISTING_STATUS_TONES: Record<ListingStatus, string> = {
  draft: 'mp-badge--neutral',
  active: 'mp-badge--success',
  reserved: 'mp-badge--warning',
  sold: 'mp-badge--info',
  removed: 'mp-badge--danger',
};

export function listingStatusLabel(status: ListingStatus | string): string {
  return LISTING_STATUS_LABELS[status as ListingStatus] ?? status;
}

export function listingStatusTone(status: ListingStatus | string): string {
  return LISTING_STATUS_TONES[status as ListingStatus] ?? 'mp-badge--neutral';
}

/** Statuses the server treats as immutable (no further edits or seller removal). */
export function isListingLocked(status: ListingStatus | string): boolean {
  return status === 'sold' || status === 'reserved' || status === 'removed';
}

/** Mirrors the server's explanation for why a listing can't be changed. */
export function listingLockedMessage(status: ListingStatus | string, action: 'edited' | 'removed'): string {
  if (status === 'sold') return `Sold listings can't be ${action}.`;
  if (status === 'reserved') {
    return `This listing is reserved while a buyer pays, so it can't be ${action}.`;
  }
  return `Removed listings can't be ${action}.`;
}

export type ReportReasonOption = { value: ReportReason; label: string };

export const REPORT_REASON_OPTIONS: ReportReasonOption[] = [
  { value: 'misleading', label: 'Misleading description or photos' },
  { value: 'prohibited', label: 'Prohibited or unsafe item' },
  { value: 'fraud', label: 'Fraud or scam' },
  { value: 'counterfeit', label: 'Counterfeit part' },
  { value: 'other', label: 'Something else' },
];

export function reportReasonLabel(reason: ReportReason | string): string {
  return REPORT_REASON_OPTIONS.find((option) => option.value === reason)?.label ?? reason;
}

export const LISTING_FIELD_TARGETS: Record<string, string> = {
  title: 'field-title',
  category: 'field-category',
  brand: 'field-brand',
  model: 'field-model',
  condition: 'field-condition',
  pricePence: 'field-price',
  description: 'field-description',
  defects: 'field-defects',
  compatibility: 'field-compatibility',
  imageIds: 'field-imageIds',
  form: 'error-summary-title',
};

export function listingFieldId(field: string): string {
  return LISTING_FIELD_TARGETS[field] ?? `field-${field.replace(/[^a-zA-Z0-9]+/g, '-')}`;
}

/** Converts Zod issues or server validation details into linked field errors. */
export function toListingFieldErrors(
  items: Array<{ field?: string; path?: Array<string | number>; message: string }>,
): FieldError[] {
  return items.map((item) => {
    const field = item.field ?? item.path?.join('.') ?? 'form';
    return {
      field: field || 'form',
      message: item.message,
      targetId: listingFieldId(field || 'form'),
    };
  });
}

/** Which of the four listing steps owns a validation path. */
export function listingStepForField(field: string): number {
  if (field === 'title' || field === 'category' || field === 'brand' || field === 'model') return 0;
  if (field === 'imageIds') return 1;
  if (
    field === 'condition' ||
    field === 'pricePence' ||
    field === 'description' ||
    field === 'defects' ||
    field === 'compatibility'
  ) {
    return 2;
  }
  return 3;
}

export interface ListingPriceResult {
  ok: boolean;
  pence?: number;
  message?: string;
}

/** Parses the seller's pound price input strictly into integer pence. */
export function parseListingPriceInput(input: string): ListingPriceResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, message: 'Enter your price' };
  const pence = poundsToPence(trimmed);
  if (pence === null) return { ok: false, message: 'Enter your price like 85 or 129.99' };
  if (pence < LISTING_PRICE_MIN_PENCE) return { ok: false, message: 'Price must be at least £1' };
  if (pence > LISTING_PRICE_MAX_PENCE) {
    return { ok: false, message: 'Price must be £2,000 or less' };
  }
  return { ok: true, pence };
}

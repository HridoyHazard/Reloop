/**
 * Saved-search helpers shared by the API and the marketplace page.
 *
 * A saved search stores the buyer's filter choices only (never sort or page).
 * Matching is intentionally deterministic and mirrors the public listing
 * filters: exact category/condition, case-insensitive brand/model, integer
 * pence price bounds and a substring search over the listing text.
 */
import { formatGBP } from './pricing.js';

export const SAVED_SEARCH_LIMIT = 20;

const FILTER_KEYS = ['category', 'brand', 'model', 'condition', 'minPrice', 'maxPrice', 'q'];

const CATEGORY_LABELS = {
  phone: 'Phones',
  laptop: 'Laptops',
  tablet: 'Tablets',
  other: 'Other parts',
};

const CONDITION_LABELS = {
  'like-new': 'Like New',
  good: 'Good',
  fair: 'Fair',
  'for-parts': 'For Parts/Repair',
};

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function price(value) {
  return Number.isInteger(value) && value >= 0 ? value : undefined;
}

/**
 * Keeps only stored filter fields, trimming text and dropping empty values.
 * @param {Record<string, unknown> | null | undefined} filters
 */
export function cleanSavedSearchFilters(filters) {
  const source = filters && typeof filters === 'object' ? filters : {};
  const cleaned = {};

  const category = text(source.category);
  if (category) cleaned.category = category;

  const brand = text(source.brand);
  if (brand) cleaned.brand = brand;

  const model = text(source.model);
  if (model) cleaned.model = model;

  const condition = text(source.condition);
  if (condition) cleaned.condition = condition;

  const minPrice = price(source.minPrice);
  if (minPrice !== undefined) cleaned.minPrice = minPrice;

  const maxPrice = price(source.maxPrice);
  if (maxPrice !== undefined) cleaned.maxPrice = maxPrice;

  const q = text(source.q);
  if (q) cleaned.q = q;

  return cleaned;
}

/** True when at least one meaningful filter remains. */
export function hasSavedSearchFilters(filters) {
  const cleaned = cleanSavedSearchFilters(filters);
  return FILTER_KEYS.some((key) => cleaned[key] !== undefined);
}

function includesText(value, needle) {
  return typeof value === 'string' && value.toLowerCase().includes(needle);
}

/**
 * Does an activated listing match a saved search?
 * @param {Record<string, unknown>} filters
 * @param {Record<string, unknown> | null | undefined} listing
 */
export function savedSearchMatchesListing(filters, listing) {
  if (!listing || typeof listing !== 'object') return false;
  const cleaned = cleanSavedSearchFilters(filters);

  if (cleaned.category && listing.category !== cleaned.category) return false;
  if (cleaned.condition && listing.condition !== cleaned.condition) return false;

  if (cleaned.brand && text(listing.brand).toLowerCase() !== cleaned.brand.toLowerCase()) {
    return false;
  }
  if (cleaned.model && text(listing.model).toLowerCase() !== cleaned.model.toLowerCase()) {
    return false;
  }

  if (cleaned.minPrice !== undefined && !(Number(listing.pricePence) >= cleaned.minPrice)) {
    return false;
  }
  if (cleaned.maxPrice !== undefined && !(Number(listing.pricePence) <= cleaned.maxPrice)) {
    return false;
  }

  if (cleaned.q) {
    const needle = cleaned.q.toLowerCase();
    const haystacks = [listing.title, listing.description, listing.brand, listing.model];
    if (!haystacks.some((field) => includesText(field, needle))) return false;
  }

  return true;
}

/**
 * Human summary used on saved-search cards.
 * @param {Record<string, unknown>} filters
 */
export function describeSavedSearch(filters) {
  const cleaned = cleanSavedSearchFilters(filters);
  const parts = [];

  if (cleaned.category) {
    parts.push(CATEGORY_LABELS[cleaned.category] ?? cleaned.category);
  }
  if (cleaned.brand) parts.push(cleaned.brand);
  if (cleaned.model) parts.push(cleaned.model);
  if (cleaned.condition) {
    parts.push(CONDITION_LABELS[cleaned.condition] ?? cleaned.condition);
  }

  if (cleaned.minPrice !== undefined && cleaned.maxPrice !== undefined) {
    parts.push(`${formatGBP(cleaned.minPrice)}–${formatGBP(cleaned.maxPrice)}`);
  } else if (cleaned.minPrice !== undefined) {
    parts.push(`From ${formatGBP(cleaned.minPrice)}`);
  } else if (cleaned.maxPrice !== undefined) {
    parts.push(`Up to ${formatGBP(cleaned.maxPrice)}`);
  }

  if (cleaned.q) parts.push(`“${cleaned.q}”`);

  return parts.length > 0 ? parts.join(' · ') : 'All used parts';
}

/**
 * Shared helpers for the parts exchange pages.
 *
 * Labels, status presentation and the mapping from validation paths to the
 * rendered field ids all live here so the pages and tests agree on one source
 * of truth. Money always stays in integer pence.
 */
import {
  EXCHANGE_POSTAGE_PENCE,
  EXCHANGE_SERVICE_FEE_PENCE,
  calculateExchange,
} from '../../shared/parts-pricing.js';
import { estimateTradeInValue } from '../../shared/valuation.js';
import type {
  ExchangePricing,
  FieldError,
  FulfilmentMethod,
  PartCategory,
  PartCondition,
  TradeInStatus,
} from '../types';

export const PART_CATEGORY_LABELS: Record<PartCategory, string> = {
  phone: 'Phone',
  laptop: 'Laptop',
  tablet: 'Tablet',
  other: 'Other part',
};

export const PART_CATEGORY_OPTIONS: Array<{ value: PartCategory; label: string }> = [
  { value: 'phone', label: 'Phone' },
  { value: 'laptop', label: 'Laptop' },
  { value: 'tablet', label: 'Tablet' },
  { value: 'other', label: 'Other part' },
];

export const PART_CONDITION_LABELS: Record<PartCondition, string> = {
  'like-new': 'Like New',
  good: 'Good',
  fair: 'Fair',
  'for-parts': 'For Parts / Repair',
};

export const PART_CONDITION_OPTIONS: Array<{ value: PartCondition; label: string }> = [
  { value: 'like-new', label: 'Like New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'for-parts', label: 'For Parts / Repair' },
];

const TRADE_IN_STATUS_LABELS: Record<TradeInStatus, string> = {
  pending: 'Pending',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  completed: 'Completed',
};

const TRADE_IN_STATUS_TONES: Record<TradeInStatus, string> = {
  pending: 'mp-badge--warning',
  under_review: 'mp-badge--info',
  approved: 'mp-badge--success',
  rejected: 'mp-badge--danger',
  completed: 'mp-badge--dark',
};

const TRADE_IN_STATUS_DESCRIPTIONS: Record<TradeInStatus, string> = {
  pending: "We've received your request and your photos are waiting for review.",
  under_review: "An assessor is checking your photos and the condition of your old part.",
  approved: 'Your trade-in value is confirmed. Pay any difference to finish the exchange.',
  rejected: "We couldn't accept this part. The reason is shown below.",
  completed: 'This exchange is complete. Thanks for keeping the part in circulation.',
};

export function partCategoryLabel(category: PartCategory | string): string {
  return PART_CATEGORY_LABELS[category as PartCategory] ?? category;
}

export function partConditionLabel(condition: PartCondition | string): string {
  return PART_CONDITION_LABELS[condition as PartCondition] ?? condition;
}

export function tradeInStatusLabel(status: TradeInStatus): string {
  return TRADE_IN_STATUS_LABELS[status] ?? status;
}

export function tradeInStatusTone(status: TradeInStatus): string {
  return TRADE_IN_STATUS_TONES[status] ?? 'mp-badge--neutral';
}

export function tradeInStatusDescription(status: TradeInStatus): string {
  return TRADE_IN_STATUS_DESCRIPTIONS[status] ?? '';
}

export function fulfilmentLabel(fulfilment: FulfilmentMethod): string {
  return fulfilment === 'postage' ? 'Tracked postage' : 'Collection from the studio';
}

/**
 * Formats a part age in whole months as human-readable text.
 * Returns an empty string for values that cannot describe an age.
 */
export function formatAge(months: number): string {
  if (!Number.isFinite(months) || months < 0) return '';
  const whole = Math.floor(months);
  if (whole === 0) return 'Less than a month';
  if (whole < 12) return `${whole} month${whole === 1 ? '' : 's'}`;

  const years = Math.floor(whole / 12);
  const rest = whole % 12;
  const yearLabel = `${years} year${years === 1 ? '' : 's'}`;
  if (rest === 0) return yearLabel;
  return `${yearLabel} ${rest} month${rest === 1 ? '' : 's'}`;
}

/**
 * Runs the same deterministic valuation the server uses, for page previews.
 * The server figure always governs the exchange.
 */
export function estimateOldPart(input: {
  category: PartCategory;
  condition: PartCondition;
  ageMonths: number;
  brand: string;
  partPricePence: number;
}): { estimatePence: number; capped: boolean } | null {
  const result = estimateTradeInValue(input) as
    | { estimatePence: number; capped: boolean }
    | null
    | undefined;
  if (!result) return null;
  return { estimatePence: result.estimatePence, capped: result.capped };
}

/**
 * Builds a preview breakdown with the shared exchange pricing rules.
 * Collection has no postage; tracked postage uses the configured flat rate.
 */
export function buildExchangePricing(input: {
  partPricePence: number;
  tradeInValuePence: number;
  fulfilment: FulfilmentMethod;
}): ExchangePricing | null {
  const pricing = calculateExchange({
    partPricePence: input.partPricePence,
    tradeInValuePence: input.tradeInValuePence,
    serviceFeePence: EXCHANGE_SERVICE_FEE_PENCE,
    postagePence: input.fulfilment === 'postage' ? EXCHANGE_POSTAGE_PENCE : 0,
  });
  return (pricing as ExchangePricing | null) ?? null;
}

const FIELD_TARGETS: Record<string, string> = {
  partSlug: 'field-partSlug',
  'oldPart.category': 'field-oldPartCategory',
  'oldPart.brand': 'field-oldPartBrand',
  'oldPart.model': 'field-oldPartModel',
  'oldPart.condition': 'field-oldPartCondition',
  'oldPart.ageMonths': 'field-oldPartAgeMonths',
  'oldPart.specs': 'field-oldPartSpecs',
  'oldPart.defects': 'field-oldPartDefects',
  imageIds: 'field-imageIds',
  'contact.name': 'field-contactName',
  'contact.email': 'field-contactEmail',
  'contact.phone': 'field-contactPhone',
  fulfilment: 'field-fulfilment',
  addressLine: 'field-addressLine',
  postcode: 'field-postcode',
  form: 'error-summary-title',
};

/** Maps a nested validation path to the id of the element that owns it. */
export function tradeInFieldId(field: string): string {
  return FIELD_TARGETS[field] ?? `field-${field.replace(/[^a-zA-Z0-9]+/g, '-')}`;
}

/**
 * Converts Zod issues or server error details into linked field errors.
 * Accepts either `{ path: [...] }` issues or `{ field: 'oldPart.brand' }`.
 */
export function toTradeInFieldErrors(
  items: Array<{ field?: string; path?: Array<string | number>; message: string }>,
): FieldError[] {
  return items.map((item) => {
    const field = item.field ?? item.path?.join('.') ?? 'form';
    return {
      field: field || 'form',
      message: item.message,
      targetId: tradeInFieldId(field || 'form'),
    };
  });
}

/** Which of the four form steps owns a validation path. */
export function tradeInStepForField(field: string): number {
  if (field === 'partSlug' || field.startsWith('oldPart.')) return 0;
  if (field === 'imageIds') return 1;
  if (
    field === 'fulfilment' ||
    field === 'addressLine' ||
    field === 'postcode' ||
    field.startsWith('contact.')
  ) {
    return 2;
  }
  return 3;
}

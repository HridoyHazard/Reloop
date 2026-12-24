import { z } from 'zod';
import { LISTING_PRICE_MAX_PENCE, LISTING_PRICE_MIN_PENCE } from './marketplace-pricing.js';

export const PART_CATEGORIES = ['phone', 'laptop', 'tablet', 'other'];
export const PART_CONDITIONS = ['like-new', 'good', 'fair', 'for-parts'];
/** Condition of ReLoop's own exchange stock, which is new or refurbished. */
export const PART_STOCK_CONDITIONS = ['new', 'refurbished'];
export const FULFILMENT_METHODS = ['collection', 'postage'];
export const REPORT_REASONS = ['misleading', 'prohibited', 'fraud', 'counterfeit', 'other'];

const categorySchema = z.enum(PART_CATEGORIES, {
  errorMap: () => ({ message: 'Choose a part category' }),
});

const conditionSchema = z.enum(PART_CONDITIONS, {
  errorMap: () => ({ message: 'Choose the condition of the part' }),
});

const fulfilmentSchema = z.enum(FULFILMENT_METHODS, {
  errorMap: () => ({ message: 'Choose collection or tracked postage' }),
});

const imageIdSchema = z.string().trim().min(1).max(64);

const emailSchema = z
  .string({ required_error: 'Enter your email address', invalid_type_error: 'Enter your email address' })
  .trim()
  .min(1, 'Enter your email address')
  .max(254, 'Email address is too long')
  .email('Enter a valid email address');

const phoneSchema = z
  .string({ required_error: 'Enter a phone number', invalid_type_error: 'Enter a phone number' })
  .trim()
  .min(7, 'Enter a phone number we can reach you on')
  .max(20, 'Phone number must be 20 characters or fewer')
  .regex(/^[0-9+()\-\s]+$/, 'Use numbers, spaces and + ( ) - only');

const addressFields = {
  addressLine: z.string().trim().max(120, 'Address must be 120 characters or fewer').optional().default(''),
  postcode: z.string().trim().max(12, 'Postcode must be 12 characters or fewer').optional().default(''),
};

/**
 * Requires a usable address when the chosen handover is postal.
 * @param {{ fulfilment?: string, addressLine?: string, postcode?: string }} data
 * @param {import('zod').RefinementCtx} ctx
 */
function requireAddressForPostage(data, ctx) {
  if (data.fulfilment !== 'postage') return;

  if (!data.addressLine || data.addressLine.trim().length < 5) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['addressLine'],
      message: 'Enter the address where the part is kept',
    });
  }
  if (!data.postcode || data.postcode.trim().length < 5) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['postcode'],
      message: 'Enter a valid postcode',
    });
  }
}

export const listingSchema = z.object({
  title: z
    .string({ required_error: 'Give your listing a title', invalid_type_error: 'Give your listing a title' })
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(120, 'Title must be 120 characters or fewer'),
  category: categorySchema,
  brand: z
    .string({ required_error: 'Enter the brand', invalid_type_error: 'Enter the brand' })
    .trim()
    .min(1, 'Enter the brand')
    .max(40, 'Brand must be 40 characters or fewer'),
  model: z
    .string({ required_error: 'Enter the model', invalid_type_error: 'Enter the model' })
    .trim()
    .min(1, 'Enter the model')
    .max(80, 'Model must be 80 characters or fewer'),
  condition: conditionSchema,
  pricePence: z
    .number({ required_error: 'Enter your price', invalid_type_error: 'Enter your price in pounds' })
    .int('Enter a price in whole pence')
    .min(LISTING_PRICE_MIN_PENCE, 'Price must be at least £1')
    .max(LISTING_PRICE_MAX_PENCE, 'Price must be £2,000 or less'),
  description: z
    .string({ required_error: 'Describe the part', invalid_type_error: 'Describe the part' })
    .trim()
    .min(10, 'Describe the part in at least 10 characters')
    .max(2000, 'Description must be 2,000 characters or fewer'),
  defects: z
    .string({ required_error: 'Disclose any wear or damage', invalid_type_error: 'Disclose any wear or damage' })
    .trim()
    .min(3, 'Disclose any wear or damage, even if it is only light scratches')
    .max(1000, 'Defects must be 1,000 characters or fewer'),
  compatibility: z.string().trim().max(200, 'Compatibility must be 200 characters or fewer').optional().default(''),
  imageIds: z
    .array(imageIdSchema)
    .min(1, 'Add at least one photo of the actual part')
    .max(6, 'Add no more than 6 photos'),
});

export const listingUpdateSchema = listingSchema
  .partial()
  .extend({
    imageIds: z
      .array(imageIdSchema)
      .min(1, 'Add at least one photo of the actual part')
      .max(6, 'Add no more than 6 photos')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Send at least one detail to update',
  });

export const MARKET_SORTS = ['newest', 'price-asc', 'price-desc'];
export const LISTING_STATUSES = ['draft', 'active', 'reserved', 'sold', 'removed'];
export const REPORT_STATUSES = ['open', 'actioned', 'dismissed'];

function emptyQueryToUndefined(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
}

function optionalQueryInteger(label) {
  return z.preprocess(
    (value) => {
      const cleaned = emptyQueryToUndefined(value);
      if (typeof cleaned === 'string' && /^\d+$/.test(cleaned.trim())) {
        return Number(cleaned.trim());
      }
      return cleaned;
    },
    z
      .number({
        required_error: `Enter ${label}`,
        invalid_type_error: `Enter ${label} as a whole number`,
      })
      .int(`Enter ${label} as a whole number`)
      .min(0, `${label} cannot be negative`)
      .max(200000, `${label} must be £2,000 or less`)
      .optional(),
  );
}

/**
 * Validated query string for `GET /api/market/listings`. Prices are integer
 * pence so the client never sends floating-point pounds.
 */
export const listingQuerySchema = z
  .object({
    category: z.preprocess(emptyQueryToUndefined, categorySchema.optional()),
    brand: z.preprocess(
      emptyQueryToUndefined,
      z.string().trim().max(40, 'Brand filter must be 40 characters or fewer').optional(),
    ),
    model: z.preprocess(
      emptyQueryToUndefined,
      z.string().trim().max(80, 'Model filter must be 80 characters or fewer').optional(),
    ),
    condition: z.preprocess(emptyQueryToUndefined, conditionSchema.optional()),
    minPrice: optionalQueryInteger('minimum price'),
    maxPrice: optionalQueryInteger('maximum price'),
    q: z.preprocess(
      emptyQueryToUndefined,
      z.string().trim().max(100, 'Search text must be 100 characters or fewer').optional(),
    ),
    sort: z.preprocess(
      emptyQueryToUndefined,
      z
        .enum(MARKET_SORTS, { errorMap: () => ({ message: 'Choose a valid sort order' }) })
        .optional()
        .default('newest'),
    ),
    page: z.preprocess(
      (value) => {
        const cleaned = emptyQueryToUndefined(value);
        if (typeof cleaned === 'string' && /^\d+$/.test(cleaned.trim())) {
          return Number(cleaned.trim());
        }
        return cleaned;
      },
      z
        .number({ invalid_type_error: 'Enter page as a whole number of 1 or more' })
        .int('Enter page as a whole number of 1 or more')
        .min(1, 'Page must be 1 or more')
        .max(100000, 'Page is too large')
        .optional()
        .default(1),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.minPrice !== undefined && data.maxPrice !== undefined && data.minPrice > data.maxPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxPrice'],
        message: 'Maximum price must be at least the minimum price',
      });
    }
  });

export const savedSearchSchema = z
  .object({
    category: z.preprocess(emptyQueryToUndefined, categorySchema.optional()),
    brand: z.preprocess(
      emptyQueryToUndefined,
      z.string().trim().max(40, 'Brand filter must be 40 characters or fewer').optional(),
    ),
    model: z.preprocess(
      emptyQueryToUndefined,
      z.string().trim().max(80, 'Model filter must be 80 characters or fewer').optional(),
    ),
    condition: z.preprocess(emptyQueryToUndefined, conditionSchema.optional()),
    minPrice: optionalQueryInteger('minimum price'),
    maxPrice: optionalQueryInteger('maximum price'),
    q: z.preprocess(
      emptyQueryToUndefined,
      z.string().trim().max(100, 'Search text must be 100 characters or fewer').optional(),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.minPrice !== undefined && data.maxPrice !== undefined && data.minPrice > data.maxPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxPrice'],
        message: 'Maximum price must be at least the minimum price',
      });
    }
    const hasFilter = [
      data.category,
      data.brand,
      data.model,
      data.condition,
      data.minPrice,
      data.maxPrice,
      data.q,
    ].some((value) => value !== undefined);
    if (!hasFilter) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['filters'],
        message: 'Choose at least one filter to save',
      });
    }
  });

export const listingRemovalSchema = z.object({
  reason: z
    .string({ required_error: 'Tell the seller why', invalid_type_error: 'Tell the seller why' })
    .trim()
    .min(5, 'Give a short reason the seller can act on')
    .max(500, 'Reason must be 500 characters or fewer'),
});

export const reportResolutionSchema = z
  .object({
    resolution: z.enum(['actioned', 'dismissed'], {
      errorMap: () => ({ message: 'Choose how to resolve the report' }),
    }),
    note: z
      .string({ required_error: 'Add a short note', invalid_type_error: 'Add a short note' })
      .trim()
      .min(3, 'Add a short note explaining the outcome')
      .max(500, 'Note must be 500 characters or fewer'),
    removeListing: z
      .boolean({ invalid_type_error: 'Choose whether to remove the listing' })
      .optional()
      .default(false),
  })
  .superRefine((data, ctx) => {
    if (data.removeListing && data.resolution !== 'actioned') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['removeListing'],
        message: 'Only an actioned report can remove the listing',
      });
    }
  });

export const tradeInSchema = z
  .object({
    partSlug: z
      .string({ required_error: 'Choose the part you want', invalid_type_error: 'Choose the part you want' })
      .trim()
      .min(1, 'Choose the part you want')
      .max(80, 'Part reference is too long'),
    oldPart: z.object({
      category: categorySchema,
      brand: z.string().trim().min(1, 'Enter the brand of your old part').max(40, 'Brand must be 40 characters or fewer'),
      model: z.string().trim().min(1, 'Enter the model of your old part').max(80, 'Model must be 80 characters or fewer'),
      condition: conditionSchema,
      ageMonths: z
        .number({ required_error: 'Enter how old the part is', invalid_type_error: 'Enter how old the part is' })
        .int('Enter the age in whole months')
        .min(0, 'Age cannot be negative')
        .max(240, 'Age must be 240 months or less'),
      specs: z.string().trim().max(300, 'Specs must be 300 characters or fewer').optional().default(''),
      defects: z
        .string({ required_error: 'Describe any faults', invalid_type_error: 'Describe any faults' })
        .trim()
        .min(3, 'Describe any faults or write "none"')
        .max(1000, 'Defects must be 1,000 characters or fewer'),
    }),
    imageIds: z
      .array(imageIdSchema)
      .min(1, 'Add at least one photo of your old part')
      .max(8, 'Add no more than 8 photos'),
    contact: z.object({
      name: z.string().trim().min(1, 'Enter your name').max(80, 'Name must be 80 characters or fewer'),
      email: emailSchema,
      phone: phoneSchema,
    }),
    fulfilment: fulfilmentSchema,
    ...addressFields,
  })
  .superRefine(requireAddressForPostage);

export const orderCreateSchema = z
  .object({
    listingId: z.string({ required_error: 'Choose a part to buy' }).trim().min(1, 'Choose a part to buy').max(64),
    fulfilment: fulfilmentSchema,
    ...addressFields,
  })
  .superRefine(requireAddressForPostage);

export const estimateSchema = z.object({
  category: categorySchema,
  condition: conditionSchema,
  ageMonths: z.number().int().min(0, 'Age cannot be negative').max(240, 'Age must be 240 months or less'),
  brand: z.string().trim().min(1, 'Enter the brand').max(40, 'Brand must be 40 characters or fewer'),
  partPricePence: z.number().int().min(0, 'Part price cannot be negative').max(2000000, 'Part price is too large'),
});

export const assessmentSchema = z.object({
  assessedValuePence: z
    .number({ required_error: 'Enter the value you are offering', invalid_type_error: 'Enter the value in pounds' })
    .int('Enter the value in whole pence')
    .min(0, 'Value cannot be negative')
    .max(200000, 'Value must be £2,000 or less'),
  notes: z.string().trim().max(1000, 'Notes must be 1,000 characters or fewer').optional().default(''),
});

export const rejectionSchema = z.object({
  reason: z
    .string({ required_error: 'Tell the student why', invalid_type_error: 'Tell the student why' })
    .trim()
    .min(5, 'Give a short reason the student can act on')
    .max(500, 'Reason must be 500 characters or fewer'),
});

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS, {
    errorMap: () => ({ message: 'Choose a reason for the report' }),
  }),
  details: z
    .string({ required_error: 'Add a little detail', invalid_type_error: 'Add a little detail' })
    .trim()
    .min(5, 'Add at least 5 characters of detail')
    .max(1000, 'Details must be 1,000 characters or fewer'),
});

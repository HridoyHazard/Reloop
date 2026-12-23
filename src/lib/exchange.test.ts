import { describe, expect, it } from 'vitest';
import {
  PART_CATEGORY_OPTIONS,
  PART_CONDITION_OPTIONS,
  buildExchangePricing,
  estimateOldPart,
  formatAge,
  fulfilmentLabel,
  partCategoryLabel,
  partConditionLabel,
  toTradeInFieldErrors,
  tradeInFieldId,
  tradeInStatusDescription,
  tradeInStatusLabel,
  tradeInStatusTone,
  tradeInStepForField,
} from './exchange';

describe('exchange labels', () => {
  it('labels part categories and conditions', () => {
    expect(PART_CATEGORY_OPTIONS.map((option) => option.value)).toEqual([
      'phone',
      'laptop',
      'tablet',
      'other',
    ]);
    expect(partCategoryLabel('phone')).toBe('Phone');
    expect(partCategoryLabel('laptop')).toBe('Laptop');
    expect(partCategoryLabel('tablet')).toBe('Tablet');
    expect(partCategoryLabel('other')).toBe('Other part');

    expect(PART_CONDITION_OPTIONS.map((option) => option.value)).toEqual([
      'like-new',
      'good',
      'fair',
      'for-parts',
    ]);
    expect(partConditionLabel('like-new')).toBe('Like New');
    expect(partConditionLabel('good')).toBe('Good');
    expect(partConditionLabel('fair')).toBe('Fair');
    expect(partConditionLabel('for-parts')).toBe('For Parts / Repair');
  });

  it('maps trade-in statuses to labels, tones and descriptions', () => {
    expect(tradeInStatusLabel('pending')).toBe('Pending');
    expect(tradeInStatusLabel('under_review')).toBe('Under review');
    expect(tradeInStatusLabel('approved')).toBe('Approved');
    expect(tradeInStatusLabel('rejected')).toBe('Rejected');
    expect(tradeInStatusLabel('completed')).toBe('Completed');

    expect(tradeInStatusTone('pending')).toBe('mp-badge--warning');
    expect(tradeInStatusTone('under_review')).toBe('mp-badge--info');
    expect(tradeInStatusTone('approved')).toBe('mp-badge--success');
    expect(tradeInStatusTone('rejected')).toBe('mp-badge--danger');
    expect(tradeInStatusTone('completed')).toBe('mp-badge--dark');

    for (const status of ['pending', 'under_review', 'approved', 'rejected', 'completed'] as const) {
      expect(tradeInStatusDescription(status).length).toBeGreaterThan(10);
    }
    expect(tradeInStatusDescription('approved')).toMatch(/pay any difference/i);
    expect(tradeInStatusDescription('rejected')).toMatch(/couldn't accept/i);
  });

  it('labels fulfilment methods', () => {
    expect(fulfilmentLabel('collection')).toBe('Collection from the studio');
    expect(fulfilmentLabel('postage')).toBe('Tracked postage');
  });
});

describe('formatAge', () => {
  it('formats whole months and years', () => {
    expect(formatAge(0)).toBe('Less than a month');
    expect(formatAge(1)).toBe('1 month');
    expect(formatAge(5)).toBe('5 months');
    expect(formatAge(11)).toBe('11 months');
    expect(formatAge(12)).toBe('1 year');
    expect(formatAge(14)).toBe('1 year 2 months');
    expect(formatAge(24)).toBe('2 years');
    expect(formatAge(25)).toBe('2 years 1 month');
    expect(formatAge(30.9)).toBe('2 years 6 months');
  });

  it('returns an empty string for values that cannot describe an age', () => {
    expect(formatAge(-1)).toBe('');
    expect(formatAge(Number.NaN)).toBe('');
    expect(formatAge(Number.POSITIVE_INFINITY)).toBe('');
  });
});

describe('estimateOldPart', () => {
  it('uses the shared valuation model for the worked example', () => {
    // 6000 base * 0.75 good * 0.8 for 24 months * 1.15 Apple = 4140 -> 4100
    expect(
      estimateOldPart({
        category: 'phone',
        condition: 'good',
        ageMonths: 24,
        brand: 'Apple',
        partPricePence: 12900,
      }),
    ).toEqual({ estimatePence: 4100, capped: false });
  });

  it('caps the credit at 60% of the part price and reports it', () => {
    expect(
      estimateOldPart({
        category: 'phone',
        condition: 'like-new',
        ageMonths: 0,
        brand: 'Apple',
        partPricePence: 5000,
      }),
    ).toEqual({ estimatePence: 3000, capped: true });
  });

  it('returns null for invalid input', () => {
    expect(
      estimateOldPart({
        category: 'phone',
        condition: 'good',
        ageMonths: -1,
        brand: 'Apple',
        partPricePence: 10000,
      }),
    ).toBeNull();
  });
});

describe('buildExchangePricing', () => {
  it('charges no postage for collection and no service fee', () => {
    const pricing = buildExchangePricing({
      partPricePence: 12900,
      tradeInValuePence: 4100,
      fulfilment: 'collection',
    });
    expect(pricing).toMatchObject({
      partPricePence: 12900,
      tradeInValuePence: 4100,
      appliedCreditPence: 4100,
      unusedCreditPence: 0,
      serviceFeePence: 0,
      postagePence: 0,
      payablePence: 8800,
      currency: 'GBP',
    });
  });

  it('adds the flat £3.49 tracked postage', () => {
    const pricing = buildExchangePricing({
      partPricePence: 12900,
      tradeInValuePence: 4100,
      fulfilment: 'postage',
    });
    expect(pricing?.postagePence).toBe(349);
    expect(pricing?.payablePence).toBe(9149);
  });

  it('caps the applied credit at the part price and leaves unused credit', () => {
    const pricing = buildExchangePricing({
      partPricePence: 5000,
      tradeInValuePence: 9000,
      fulfilment: 'collection',
    });
    expect(pricing).toMatchObject({
      appliedCreditPence: 5000,
      unusedCreditPence: 4000,
      payablePence: 0,
    });
  });

  it('returns null for invalid amounts', () => {
    expect(
      buildExchangePricing({
        partPricePence: -100,
        tradeInValuePence: 1000,
        fulfilment: 'collection',
      }),
    ).toBeNull();
  });
});

describe('trade-in field mapping', () => {
  it('maps nested paths to rendered field ids', () => {
    expect(tradeInFieldId('partSlug')).toBe('field-partSlug');
    expect(tradeInFieldId('oldPart.brand')).toBe('field-oldPartBrand');
    expect(tradeInFieldId('oldPart.defects')).toBe('field-oldPartDefects');
    expect(tradeInFieldId('imageIds')).toBe('field-imageIds');
    expect(tradeInFieldId('contact.email')).toBe('field-contactEmail');
    expect(tradeInFieldId('fulfilment')).toBe('field-fulfilment');
    expect(tradeInFieldId('addressLine')).toBe('field-addressLine');
    expect(tradeInFieldId('postcode')).toBe('field-postcode');
    expect(tradeInFieldId('form')).toBe('error-summary-title');
  });

  it('sanitises unknown paths rather than throwing', () => {
    expect(tradeInFieldId('oldPart.extra thing!')).toBe('field-oldPart-extra-thing-');
  });

  it('converts server details and Zod issues into linked field errors', () => {
    expect(
      toTradeInFieldErrors([
        { field: 'oldPart.brand', message: 'Enter the brand of your old part' },
        { path: ['contact', 'email'], message: 'Enter a valid email address' },
        { message: 'Something went wrong' },
      ]),
    ).toEqual([
      {
        field: 'oldPart.brand',
        message: 'Enter the brand of your old part',
        targetId: 'field-oldPartBrand',
      },
      {
        field: 'contact.email',
        message: 'Enter a valid email address',
        targetId: 'field-contactEmail',
      },
      { field: 'form', message: 'Something went wrong', targetId: 'error-summary-title' },
    ]);
  });

  it('assigns each validation path to its form step', () => {
    expect(tradeInStepForField('partSlug')).toBe(0);
    expect(tradeInStepForField('oldPart.category')).toBe(0);
    expect(tradeInStepForField('oldPart.brand')).toBe(0);
    expect(tradeInStepForField('oldPart.defects')).toBe(0);
    expect(tradeInStepForField('imageIds')).toBe(1);
    expect(tradeInStepForField('fulfilment')).toBe(2);
    expect(tradeInStepForField('addressLine')).toBe(2);
    expect(tradeInStepForField('postcode')).toBe(2);
    expect(tradeInStepForField('contact.name')).toBe(2);
    expect(tradeInStepForField('contact.phone')).toBe(2);
    expect(tradeInStepForField('form')).toBe(3);
  });
});

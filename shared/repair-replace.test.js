import { describe, expect, it } from 'vitest';
import rawCatalog from './catalog.json' with { type: 'json' };
import rawParts from './parts.json' with { type: 'json' };
import {
  EXPENSIVE_REPAIR_THRESHOLD_PENCE,
  buildRepairOrReplaceAdvice,
  describeRepairOrReplaceAdvice,
  matchingExchangeParts,
  repairKindFor,
} from './repair-replace.js';

const build = (overrides = {}) =>
  buildRepairOrReplaceAdvice({
    catalog: rawCatalog,
    parts: rawParts,
    repairId: 'phone-screen',
    isStudent: true,
    device: {},
    ...overrides,
  });

describe('repairKindFor', () => {
  it('strips the category prefix from a repair id', () => {
    expect(repairKindFor('phone-screen')).toBe('screen');
    expect(repairKindFor('laptop-charging-port')).toBe('charging-port');
    expect(repairKindFor('phone-back-glass')).toBe('back-glass');
  });
});

describe('matchingExchangeParts', () => {
  it('matches screen repairs to display assemblies and prefers the cheapest', () => {
    const matches = matchingExchangeParts(rawParts, 'phone-screen');
    const titles = matches.map((part) => part.title);

    expect(titles).toEqual([
      'iPhone 13 OLED display assembly',
      'Pixel 7 OLED display',
      'Galaxy S22 AMOLED screen',
    ]);
    expect(matches[0].pricePence).toBe(12900);
  });

  it('prefers the student device brand and model when known', () => {
    const samsung = matchingExchangeParts(rawParts, 'phone-screen', {
      brand: 'Samsung',
      model: 'Galaxy S22',
    });
    expect(samsung[0].slug).toBe('galaxy-s22-amoled');

    const pixel = matchingExchangeParts(rawParts, 'phone-screen', {
      brand: 'Google',
      model: 'Pixel 7',
    });
    expect(pixel[0].slug).toBe('pixel-7-display');
  });

  it('matches laptop SSD, keyboard, battery and back-glass repairs', () => {
    expect(matchingExchangeParts(rawParts, 'laptop-ssd')[0].slug).toBe('dell-xps-13-ssd');
    expect(matchingExchangeParts(rawParts, 'laptop-keyboard')[0].slug).toBe('macbook-pro-13-topcase');
    expect(matchingExchangeParts(rawParts, 'laptop-battery').map((part) => part.slug)).toEqual(
      expect.arrayContaining(['macbook-air-m1-battery', 'thinkpad-t480-battery']),
    );
    expect(matchingExchangeParts(rawParts, 'phone-back-glass')[0].slug).toBe('iphone-13-back-glass');
  });

  it('returns no candidates for diagnostics or unknown repair kinds', () => {
    expect(matchingExchangeParts(rawParts, 'phone-diagnostic')).toEqual([]);
    expect(matchingExchangeParts(rawParts, 'phone-nonsense')).toEqual([]);
    expect(matchingExchangeParts(rawParts, '')).toEqual([]);
  });
});

describe('buildRepairOrReplaceAdvice', () => {
  it('returns advice for an expensive repair using the student price', () => {
    const advice = build();

    expect(EXPENSIVE_REPAIR_THRESHOLD_PENCE).toBe(5000);
    expect(advice).not.toBeNull();
    expect(advice).toMatchObject({
      repairId: 'phone-screen',
      repairName: 'Screen replacement',
      repairPricePence: 5015,
      standardPricePence: 5900,
      studentDiscountApplied: true,
    });
    expect(advice.part).toMatchObject({
      slug: 'iphone-13-oled-display',
      title: 'iPhone 13 OLED display assembly',
      pricePence: 12900,
    });
    // Indicative trade-in: Apple phone, Good, 24 months -> £32 (default brand factor).
    expect(advice.creditPence).toBe(3200);
    expect(advice.appliedCreditPence).toBe(3200);
    expect(advice.netPence).toBe(9700);
    expect(advice.postagePence).toBe(349);
    expect(advice.exchangeHref).toBe('/exchange/new?part=iphone-13-oled-display');
    expect(advice.partHref).toBe('/exchange/parts/iphone-13-oled-display');
    expect(advice.browseHref).toBe('/exchange/parts');
    expect(advice.marketHref).toBe('/market?category=phone&q=screen');
  });

  it('uses the known device brand for the credit and the matching part', () => {
    const advice = build({
      device: { brand: 'Samsung', model: 'Galaxy S22' },
    });
    expect(advice.part.slug).toBe('galaxy-s22-amoled');
    // Samsung factor 1 -> 6000 * 0.75 * 0.8 * 1 = 3600, rounded to £36.
    expect(advice.creditPence).toBe(3600);
    expect(advice.netPence).toBe(10900);
  });

  it('shows a credit-toward-upgrade fallback when no exchange part matches', () => {
    // Back glass at standard price (£55) is expensive; a Pixel owner is not
    // offered the only iPhone back glass in stock.
    const advice = build({
      repairId: 'phone-back-glass',
      isStudent: false,
      device: { brand: 'Pixel' },
    });
    expect(advice).not.toBeNull();
    expect(advice.part).toBeNull();
    expect(advice.netPence).toBeNull();
    expect(advice.creditPence).toBeGreaterThan(0);
    expect(advice.exchangeHref).toContain('/exchange/new?');
    expect(advice.browseHref).toBe('/exchange/parts');

    const noMatch = build({ repairId: 'phone-screen', parts: [] });
    expect(noMatch.part).toBeNull();
    expect(noMatch.netPence).toBeNull();
    expect(noMatch.creditPence).toBeGreaterThan(0);
  });

  it('returns null for cheap repairs and invalid input', () => {
    // Phone battery student price is £38.25, below the threshold.
    expect(build({ repairId: 'phone-battery' })).toBeNull();
    // Same repair at full price (£45) is still under the threshold.
    expect(build({ repairId: 'phone-battery', isStudent: false })).toBeNull();
    // Charging port at full price is £49, just under.
    expect(build({ repairId: 'phone-charging-port', isStudent: false })).toBeNull();
    // Back glass at full price is £55, over the threshold.
    expect(build({ repairId: 'phone-back-glass', isStudent: false })).not.toBeNull();
    expect(build({ repairId: 'missing-repair' })).toBeNull();
    expect(buildRepairOrReplaceAdvice(null)).toBeNull();
  });

  it('treats a repair that lands exactly on the threshold as expensive', () => {
    const catalog = {
      discountPercent: 0,
      repairs: [
        { id: 'phone-screen', category: 'phone', name: 'Screen replacement', price: 50, duration: '45 min', includes: [] },
      ],
    };
    const advice = buildRepairOrReplaceAdvice({
      catalog,
      parts: rawParts,
      repairId: 'phone-screen',
      isStudent: false,
    });
    expect(advice?.repairPricePence).toBe(EXPENSIVE_REPAIR_THRESHOLD_PENCE);
  });

  it('keeps laptop repairs on laptop exchange stock', () => {
    const advice = build({
      repairId: 'laptop-battery',
      isStudent: true,
      device: { brand: 'Apple', model: 'MacBook Air M1' },
    });
    expect(advice.part.slug).toBe('macbook-air-m1-battery');
    expect(advice.part.pricePence).toBe(8900);
    // Apple laptop raw credit: 9000 * 0.75 * 0.8 * 1.15 = 6210, rounded to
    // £62, then capped at 60% of the £89 part price -> £53.40.
    expect(advice.creditPence).toBe(5340);
    expect(advice.netPence).toBe(3560);
    expect(advice.marketHref).toBe('/market?category=laptop&q=battery');
  });

  it('builds a readable one-line summary', () => {
    expect(describeRepairOrReplaceAdvice(build())).toBe(
      'Screen replacement £50.15 — or buy a tested exchange part from £129 and trade in your old one.',
    );
    const noPart = build({
      repairId: 'phone-back-glass',
      isStudent: false,
      device: { brand: 'Pixel' },
      parts: [],
    });
    expect(describeRepairOrReplaceAdvice(noPart)).toContain('or trade in your old one for an indicative');
    expect(describeRepairOrReplaceAdvice(null)).toBe('');
  });
});

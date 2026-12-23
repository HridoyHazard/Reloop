import { describe, expect, it } from 'vitest';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { loadPartsCatalog, seedParts } from './parts.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');

describe('seedParts', () => {
  it('seeds every exchange part from the shared catalog with prices in pence', async () => {
    const repositories = createRepositories(createMemoryDatabase());

    const result = await seedParts({ repositories, now: () => NOW });

    expect(result.inserted).toBe(15);
    expect(result.existing).toBe(0);
    expect(await repositories.parts.count()).toBe(15);

    const display = await repositories.parts.findOne({ slug: 'iphone-13-oled-display' });
    expect(display).toMatchObject({
      slug: 'iphone-13-oled-display',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      title: 'iPhone 13 OLED display assembly',
      condition: 'new',
      pricePence: 12900,
      stock: 4,
      featured: true,
      active: true,
      imageIds: [],
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    expect(typeof display._id).toBe('string');
  });

  it('is idempotent: a second run inserts nothing and leaves existing parts untouched', async () => {
    const repositories = createRepositories(createMemoryDatabase());
    await seedParts({ repositories, now: () => NOW });
    const priced = await repositories.parts.findOne({ slug: 'pixel-7-display' });
    await repositories.parts.update(priced._id, { pricePence: 13500 });

    const second = await seedParts({ repositories, now: () => NOW });

    expect(second).toMatchObject({ inserted: 0, existing: 15, total: 15 });
    expect(await repositories.parts.count()).toBe(15);
    expect((await repositories.parts.findOne({ slug: 'pixel-7-display' })).pricePence).toBe(13500);
  });

  it('inserts only the missing part when the catalog grows', async () => {
    const repositories = createRepositories(createMemoryDatabase());
    const catalog = loadPartsCatalog();
    await seedParts({ repositories, catalog, now: () => NOW });
    const extended = {
      ...catalog,
      parts: [
        ...catalog.parts,
        {
          slug: 'pixel-9-battery',
          category: 'phone',
          brand: 'Google',
          model: 'Pixel 9',
          title: 'Pixel 9 battery',
          condition: 'new',
          spec: '4,700 mAh service pack.',
          price: 49,
          stock: 3,
          featured: false,
        },
      ],
    };

    const result = await seedParts({ repositories, catalog: extended, now: () => NOW });

    expect(result).toMatchObject({ inserted: 1, existing: 15, total: 16 });
    const added = await repositories.parts.findOne({ slug: 'pixel-9-battery' });
    expect(added.pricePence).toBe(4900);
  });
});

describe('loadPartsCatalog', () => {
  it('reads every catalog part as sellable stock with valid pence prices', () => {
    const catalog = loadPartsCatalog();

    expect(catalog.parts).toHaveLength(15);
    for (const part of catalog.parts) {
      expect(Number.isInteger(part.price)).toBe(true);
      expect(part.price).toBeGreaterThan(0);
      expect(part.stock).toBeGreaterThan(0);
    }
  });
});

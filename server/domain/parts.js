import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidPartPrice } from '../../shared/parts-pricing.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PARTS_FILE = path.join(__dirname, '../../shared/parts.json');

/**
 * Reads and validates the ReLoop exchange stock catalogue.
 *
 * @returns {{ currency: string, postagePence: number, exchangeServiceFeePence: number, parts: Array<object> }}
 */
export function loadPartsCatalog() {
  const catalog = JSON.parse(fs.readFileSync(PARTS_FILE, 'utf8'));
  if (!catalog || !Array.isArray(catalog.parts)) {
    throw new Error('Exchange parts catalogue is missing a parts array.');
  }

  const seen = new Set();
  for (const part of catalog.parts) {
    if (!part || typeof part.slug !== 'string' || !part.slug) {
      throw new Error('Every exchange part needs a slug.');
    }
    if (seen.has(part.slug)) {
      throw new Error(`Duplicate exchange part slug: ${part.slug}`);
    }
    seen.add(part.slug);
    if (!Number.isInteger(part.price) || !isValidPartPrice(part.price * 100)) {
      throw new Error(`Exchange part ${part.slug} has an invalid price.`);
    }
    if (!Number.isInteger(part.stock) || part.stock < 0) {
      throw new Error(`Exchange part ${part.slug} has invalid stock.`);
    }
  }

  return catalog;
}

/**
 * Seeds ReLoop's own exchange stock into the `parts` collection, idempotently
 * by slug. Existing parts are left untouched so admin price edits survive a
 * reboot.
 *
 * @param {{
 *   repositories: { parts: object },
 *   catalog?: ReturnType<typeof loadPartsCatalog>,
 *   now?: () => Date,
 * }} input
 * @returns {Promise<{ inserted: number, existing: number, total: number }>}
 */
export async function seedParts({ repositories, catalog = loadPartsCatalog(), now = () => new Date() }) {
  const { parts } = repositories;
  const at = now().toISOString();
  let inserted = 0;
  let existing = 0;

  for (const part of catalog.parts) {
    const found = await parts.findOne({ slug: part.slug });
    if (found) {
      existing += 1;
      continue;
    }

    await parts.insert({
      slug: part.slug,
      category: part.category,
      brand: part.brand,
      model: part.model,
      title: part.title,
      condition: part.condition,
      spec: part.spec,
      pricePence: part.price * 100,
      stock: part.stock,
      featured: Boolean(part.featured),
      active: true,
      imageIds: [],
      createdAt: at,
      updatedAt: at,
    });
    inserted += 1;
  }

  return { inserted, existing, total: inserted + existing };
}

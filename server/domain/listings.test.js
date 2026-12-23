import { beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import {
  ListingError,
  MARKET_PER_PAGE,
  createListingService,
  toPublicListing,
} from './listings.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();

const SELLER = {
  _id: 'seller-1',
  role: 'student',
  status: 'active',
  displayName: 'Ada Lovelace',
  email: 'ada@ucl.ac.uk',
  passwordHash: 'secret-hash',
  studentStatus: 'verified',
  createdAt: '2026-01-01T00:00:00.000Z',
};
const OTHER = {
  _id: 'seller-2',
  role: 'student',
  status: 'active',
  displayName: 'Grace Hopper',
  email: 'grace@ucl.ac.uk',
  passwordHash: 'other-hash',
  studentStatus: 'pending-id-check',
  createdAt: '2026-02-01T00:00:00.000Z',
};
const ADMIN = { _id: 'admin-1', role: 'admin', status: 'active', displayName: 'ReLoop Admin' };

let repositories;
let service;
let clock;

function advance(ms) {
  clock = new Date(clock.getTime() + ms);
}

const validInput = (overrides = {}) => ({
  title: 'iPhone 13 OLED screen assembly',
  category: 'phone',
  brand: 'Apple',
  model: 'iPhone 13',
  condition: 'good',
  pricePence: 8500,
  description: 'Genuine pull from a working phone, no dead pixels.',
  defects: 'Light scratches on the glass edge.',
  compatibility: 'iPhone 13 A2633',
  imageIds: ['img-1'],
  ...overrides,
});

async function addImage(id, ownerId = SELLER._id, overrides = {}) {
  await repositories.images.insert({
    _id: id,
    ownerId,
    purpose: 'listing',
    visibility: 'public',
    filename: `ab/${id}.png`,
    mime: 'image/png',
    bytes: 120,
    sha256: 'hash',
    width: 10,
    height: 10,
    createdAt: NOW_ISO,
    ...overrides,
  });
  return id;
}

async function createListing(overrides = {}, userId = SELLER._id) {
  const listing = await service.createListing({ userId, input: validInput(overrides) });
  advance(1000);
  return listing;
}

function list(query = {}) {
  return service.listListings({ query });
}

async function expectListingError(promise, status, code) {
  const error = await promise.then(
    () => null,
    (reason) => reason,
  );
  expect(error).toBeInstanceOf(ListingError);
  expect(error).toMatchObject({ status, code });
  return error;
}

async function seedBaseListings() {
  const iphone = await createListing({
    title: 'iPhone 13 OLED screen assembly',
    category: 'phone',
    brand: 'Apple',
    model: 'iPhone 13',
    condition: 'good',
    pricePence: 8500,
    description: 'Genuine pull from a working phone, no dead pixels.',
    defects: 'Light scratches on the glass edge.',
  });
  const macbook = await createListing({
    title: 'MacBook Air M1 battery',
    category: 'laptop',
    brand: 'Apple',
    model: 'MacBook Air M1',
    condition: 'like-new',
    pricePence: 4500,
    description: 'Cycle count 32, holds charge well.',
    defects: 'None.',
  });
  const galaxy = await createListing({
    title: 'Galaxy S21 back glass',
    category: 'phone',
    brand: 'Samsung',
    model: 'Galaxy S21',
    condition: 'fair',
    pricePence: 1200,
    description: 'Glass replacement, fits UK model.',
    defects: 'Cracked corner.',
  });
  const ipad = await createListing({
    title: 'iPad Air 4 charging port flex',
    category: 'tablet',
    brand: 'Apple',
    model: 'iPad Air 4',
    condition: 'for-parts',
    pricePence: 2500,
    description: 'Charging flex pulled from water damaged tablet.',
    defects: 'Not tested.',
  });
  const sold = await createListing({
    title: 'Sold Pixel 6 screen',
    category: 'phone',
    brand: 'Google',
    model: 'Pixel 6',
    pricePence: 3000,
  });
  await repositories.listings.update(sold.id, { status: 'sold' });
  const reserved = await createListing({
    title: 'Reserved Pixel 7 screen',
    category: 'phone',
    brand: 'Google',
    model: 'Pixel 7',
    pricePence: 6000,
  });
  await repositories.listings.update(reserved.id, { status: 'reserved' });
  const removed = await createListing({
    title: 'Removed Huawei screen',
    category: 'phone',
    brand: 'Huawei',
    model: 'P40',
    pricePence: 1500,
  });
  await repositories.listings.update(removed.id, {
    status: 'removed',
    moderation: { state: 'removed', reason: 'Removed by seller', by: SELLER._id, at: NOW_ISO },
  });
  return { iphone, macbook, galaxy, ipad, sold, reserved, removed };
}

beforeEach(async () => {
  repositories = createRepositories(createMemoryDatabase());
  clock = NOW;
  service = createListingService({ repositories, now: () => clock });
  await repositories.users.insert({ ...SELLER });
  await repositories.users.insert({ ...OTHER });
  await repositories.users.insert({ ...ADMIN });
  await addImage('img-1');
  await addImage('img-2');
  await addImage('img-other', OTHER._id);
  await addImage('img-private', SELLER._id, { purpose: 'tradein', visibility: 'private' });
});

describe('createListing', () => {
  it('creates an active listing with server-owned fields and a trimmed copy', async () => {
    const listing = await service.createListing({
      userId: SELLER._id,
      input: validInput({
        title: '  iPhone 13 OLED screen assembly  ',
        brand: ' Apple ',
        model: ' iPhone 13 ',
        status: 'sold',
        views: 999,
        sellerId: 'somebody-else',
        moderation: { state: 'none', reason: null, by: null, at: null },
      }),
    });

    expect(listing).toMatchObject({
      id: expect.any(String),
      sellerId: SELLER._id,
      title: 'iPhone 13 OLED screen assembly',
      category: 'phone',
      brand: 'Apple',
      model: 'iPhone 13',
      condition: 'good',
      pricePence: 8500,
      description: 'Genuine pull from a working phone, no dead pixels.',
      defects: 'Light scratches on the glass edge.',
      compatibility: 'iPhone 13 A2633',
      imageIds: ['img-1'],
      status: 'active',
      views: 0,
      moderation: { state: 'none', reason: null, by: null, at: null },
      publishedAt: NOW_ISO,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(listing).not.toHaveProperty('_id');
    expect(toPublicListing(await repositories.listings.findById(listing.id))).toEqual(listing);
  });

  it('cannot publish without at least one photo', async () => {
    const error = await expectListingError(
      service.createListing({ userId: SELLER._id, input: validInput({ imageIds: [] }) }),
      422,
      'validation_error',
    );
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'imageIds' })]),
    );
    expect(await repositories.listings.count({})).toBe(0);
  });

  it('enforces the £1 to £2,000 price bounds', async () => {
    const tooCheap = await expectListingError(
      service.createListing({ userId: SELLER._id, input: validInput({ pricePence: 99 }) }),
      422,
      'validation_error',
    );
    expect(tooCheap.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'pricePence' })]),
    );

    const tooDear = await expectListingError(
      service.createListing({ userId: SELLER._id, input: validInput({ pricePence: 200001 }) }),
      422,
      'validation_error',
    );
    expect(tooDear.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'pricePence' })]),
    );

    const lowest = await createListing({ pricePence: 100 });
    const highest = await createListing({ pricePence: 200000 });
    expect(lowest.pricePence).toBe(100);
    expect(highest.pricePence).toBe(200000);
    expect(await repositories.listings.count({})).toBe(2);
  });

  it('rejects photos the seller does not own or that are not public listing photos', async () => {
    await expectListingError(
      service.createListing({ userId: SELLER._id, input: validInput({ imageIds: ['img-other'] }) }),
      422,
      'invalid_images',
    );
    await expectListingError(
      service.createListing({ userId: SELLER._id, input: validInput({ imageIds: ['img-private'] }) }),
      422,
      'invalid_images',
    );
    await expectListingError(
      service.createListing({ userId: SELLER._id, input: validInput({ imageIds: ['missing'] }) }),
      422,
      'invalid_images',
    );
    expect(await repositories.listings.count({})).toBe(0);
  });
});

describe('updateListing', () => {
  it('lets the owner update a subset and ignores server-owned fields', async () => {
    const created = await createListing();
    await repositories.images.insert({
      _id: 'img-3',
      ownerId: SELLER._id,
      purpose: 'listing',
      visibility: 'public',
      filename: 'cd/img-3.png',
      mime: 'image/png',
      bytes: 120,
      sha256: 'hash',
      width: 10,
      height: 10,
      createdAt: NOW_ISO,
    });

    const updated = await service.updateListing({
      id: created.id,
      userId: SELLER._id,
      input: {
        pricePence: 7900,
        defects: 'Charging flex needs reseating.',
        imageIds: ['img-2', 'img-3'],
        status: 'sold',
        views: 500,
        sellerId: OTHER._id,
      },
    });

    expect(updated).toMatchObject({
      id: created.id,
      sellerId: SELLER._id,
      title: created.title,
      pricePence: 7900,
      defects: 'Charging flex needs reseating.',
      imageIds: ['img-2', 'img-3'],
      status: 'active',
      views: 0,
      createdAt: created.createdAt,
    });
    expect(updated.updatedAt > created.updatedAt).toBe(true);
  });

  it('rejects an empty patch and invalid prices', async () => {
    const created = await createListing();
    const empty = await expectListingError(
      service.updateListing({ id: created.id, userId: SELLER._id, input: {} }),
      422,
      'validation_error',
    );
    expect(empty.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'form' })]),
    );

    const invalid = await expectListingError(
      service.updateListing({ id: created.id, userId: SELLER._id, input: { pricePence: 50 } }),
      422,
      'validation_error',
    );
    expect(invalid.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'pricePence' })]),
    );
  });

  it('returns 404 to other sellers and for unknown listings', async () => {
    const created = await createListing();
    await expectListingError(
      service.updateListing({ id: created.id, userId: OTHER._id, input: { pricePence: 1000 } }),
      404,
      'not_found',
    );
    await expectListingError(
      service.updateListing({ id: 'nope', userId: SELLER._id, input: { pricePence: 1000 } }),
      404,
      'not_found',
    );
  });

  it('keeps sold, reserved and removed listings immutable', async () => {
    for (const status of ['sold', 'reserved', 'removed']) {
      const created = await createListing();
      await repositories.listings.update(created.id, { status });
      await expectListingError(
        service.updateListing({ id: created.id, userId: SELLER._id, input: { pricePence: 1000 } }),
        409,
        'invalid_transition',
      );
    }
  });

  it('rejects replacement photos that are not the owner’s public listing photos', async () => {
    const created = await createListing();
    await expectListingError(
      service.updateListing({
        id: created.id,
        userId: SELLER._id,
        input: { imageIds: ['img-other'] },
      }),
      422,
      'invalid_images',
    );
    const stored = await repositories.listings.findById(created.id);
    expect(stored.imageIds).toEqual(['img-1']);
  });
});

describe('removeListing', () => {
  it('marks the listing removed for the owner and hides it from public results', async () => {
    const created = await createListing();
    const removed = await service.removeListing({ id: created.id, userId: SELLER._id });

    expect(removed).toMatchObject({
      id: created.id,
      status: 'removed',
      moderation: {
        state: 'removed',
        reason: 'Removed by seller',
        by: SELLER._id,
        at: removed.updatedAt,
      },
    });

    const publicList = await list();
    expect(publicList.listings.map((row) => row.id)).not.toContain(created.id);
    await expectListingError(service.getListing({ id: created.id }), 404, 'not_found');

    const mine = await service.listMine({ userId: SELLER._id });
    expect(mine.find((row) => row.id === created.id)).toMatchObject({ status: 'removed' });

    const again = await service.removeListing({ id: created.id, userId: SELLER._id });
    expect(again.status).toBe('removed');
  });

  it('returns 404 to other sellers and for unknown listings', async () => {
    const created = await createListing();
    await expectListingError(
      service.removeListing({ id: created.id, userId: OTHER._id }),
      404,
      'not_found',
    );
    await expectListingError(
      service.removeListing({ id: 'nope', userId: SELLER._id }),
      404,
      'not_found',
    );
  });

  it('does not let the owner remove a sold or reserved listing', async () => {
    for (const status of ['sold', 'reserved']) {
      const created = await createListing();
      await repositories.listings.update(created.id, { status });
      await expectListingError(
        service.removeListing({ id: created.id, userId: SELLER._id }),
        409,
        'invalid_transition',
      );
    }
  });
});

describe('getListing', () => {
  it('returns the seller summary without private fields and increments views', async () => {
    const created = await createListing();
    const first = await service.getListing({ id: created.id });

    expect(first).toMatchObject({
      id: created.id,
      views: 1,
      seller: {
        id: SELLER._id,
        displayName: 'Ada Lovelace',
        memberSince: SELLER.createdAt,
        studentStatus: 'verified',
      },
    });
    const serialized = JSON.stringify(first);
    expect(serialized).not.toContain('ada@ucl.ac.uk');
    expect(serialized).not.toContain('secret-hash');

    const second = await service.getListing({ id: created.id });
    expect(second.views).toBe(2);
  });

  it('keeps reserved and sold listings viewable with their status', async () => {
    for (const status of ['reserved', 'sold']) {
      const created = await createListing();
      await repositories.listings.update(created.id, { status });
      const detail = await service.getListing({ id: created.id });
      expect(detail).toMatchObject({ id: created.id, status });
    }
  });

  it('returns 404 for unknown, removed and draft listings', async () => {
    const created = await createListing();
    await repositories.listings.update(created.id, { status: 'removed' });
    await expectListingError(service.getListing({ id: created.id }), 404, 'not_found');
    await expectListingError(service.getListing({ id: 'nope' }), 404, 'not_found');

    const draft = await createListing();
    await repositories.listings.update(draft.id, { status: 'draft' });
    await expectListingError(service.getListing({ id: draft.id }), 404, 'not_found');
  });
});

describe('listListings', () => {
  let fixture;

  beforeEach(async () => {
    fixture = await seedBaseListings();
  });

  it('returns only active listings newest first with seller summaries and metadata', async () => {
    const result = await list();

    expect(result.meta).toEqual({
      total: 4,
      page: 1,
      perPage: MARKET_PER_PAGE,
      totalPages: 1,
    });
    const titles = result.listings.map((row) => row.title);
    expect(titles).toContain('iPhone 13 OLED screen assembly');
    expect(titles).toContain('MacBook Air M1 battery');
    expect(titles).toContain('Galaxy S21 back glass');
    expect(titles).toContain('iPad Air 4 charging port flex');
    expect(titles).not.toContain('Sold Pixel 6 screen');
    expect(titles).not.toContain('Reserved Pixel 7 screen');
    expect(titles).not.toContain('Removed Huawei screen');
    for (const row of result.listings) {
      expect(row.seller).toMatchObject({ id: SELLER._id, displayName: 'Ada Lovelace' });
      expect(row).not.toHaveProperty('_id');
    }
    expect(result.listings[0].id).toBe(fixture.ipad.id);
  });

  it('filters by category, brand, model and condition case-insensitively', async () => {
    expect((await list({ category: 'phone' })).listings.map((row) => row.id).sort()).toEqual(
      [fixture.iphone.id, fixture.galaxy.id].sort(),
    );

    expect((await list({ brand: 'apple' })).meta.total).toBe(3);
    expect((await list({ brand: ' APPLE ' })).meta.total).toBe(3);
    expect((await list({ model: 'iphone 13' })).listings.map((row) => row.id)).toEqual([
      fixture.iphone.id,
    ]);
    expect((await list({ condition: 'fair' })).listings.map((row) => row.id)).toEqual([
      fixture.galaxy.id,
    ]);
    expect(
      (await list({ category: 'phone', brand: 'samsung' })).listings.map((row) => row.id),
    ).toEqual([fixture.galaxy.id]);
    expect((await list({ category: 'laptop', condition: 'good' })).meta.total).toBe(0);
  });

  it('filters inclusively by minimum and maximum price', async () => {
    expect((await list({ minPrice: '2500' })).meta.total).toBe(3);
    expect((await list({ maxPrice: '2500' })).meta.total).toBe(2);
    const band = await list({ minPrice: '2500', maxPrice: '4500' });
    expect(band.listings.map((row) => row.id).sort()).toEqual(
      [fixture.macbook.id, fixture.ipad.id].sort(),
    );
    expect((await list({ minPrice: '4500', maxPrice: '4500' })).listings.map((row) => row.id)).toEqual([
      fixture.macbook.id,
    ]);
  });

  it('searches title, description, brand and model with escaped text', async () => {
    expect((await list({ q: 'OLED' })).listings.map((row) => row.id)).toEqual([
      fixture.iphone.id,
    ]);
    expect((await list({ q: 'cycle count' })).listings.map((row) => row.id)).toEqual([
      fixture.macbook.id,
    ]);
    expect((await list({ q: 'samsung' })).listings.map((row) => row.id)).toEqual([
      fixture.galaxy.id,
    ]);
    expect((await list({ q: 'air 4' })).listings.map((row) => row.id)).toEqual([fixture.ipad.id]);
    expect((await list({ q: '.*' })).listings).toEqual([]);
  });

  it('sorts by newest, price ascending and price descending', async () => {
    expect((await list({ sort: 'newest' })).listings.map((row) => row.id)).toEqual([
      fixture.ipad.id,
      fixture.galaxy.id,
      fixture.macbook.id,
      fixture.iphone.id,
    ]);
    expect((await list({ sort: 'price-asc' })).listings.map((row) => row.pricePence)).toEqual([
      1200, 2500, 4500, 8500,
    ]);
    expect((await list({ sort: 'price-desc' })).listings.map((row) => row.pricePence)).toEqual([
      8500, 4500, 2500, 1200,
    ]);
  });

  it('paginates with page metadata and returns an empty page past the end', async () => {
    for (let index = 0; index < 10; index += 1) {
      await createListing({ title: `Extra part number ${index}`, pricePence: 500 + index * 10 });
    }

    const first = await list({ page: '1' });
    expect(first.listings).toHaveLength(MARKET_PER_PAGE);
    expect(first.meta).toEqual({ total: 14, page: 1, perPage: MARKET_PER_PAGE, totalPages: 2 });

    const second = await list({ page: '2' });
    expect(second.listings).toHaveLength(2);
    expect(second.meta).toEqual({ total: 14, page: 2, perPage: MARKET_PER_PAGE, totalPages: 2 });

    const past = await list({ page: '3' });
    expect(past.listings).toEqual([]);
    expect(past.meta).toEqual({ total: 14, page: 3, perPage: MARKET_PER_PAGE, totalPages: 2 });
  });

  it('rejects invalid filters, prices and pages with field details', async () => {
    const badCategory = await expectListingError(list({ category: 'toaster' }), 422, 'validation_error');
    expect(badCategory.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'category' })]),
    );

    const badSort = await expectListingError(list({ sort: 'cheapest' }), 422, 'validation_error');
    expect(badSort.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'sort' })]),
    );

    const badPage = await expectListingError(list({ page: '0' }), 422, 'validation_error');
    expect(badPage.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'page' })]),
    );

    const badRange = await expectListingError(
      list({ minPrice: '5000', maxPrice: '1000' }),
      422,
      'validation_error',
    );
    expect(badRange.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'maxPrice' })]),
    );

    const badNumber = await expectListingError(list({ minPrice: 'cheap' }), 422, 'validation_error');
    expect(badNumber.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'minPrice' })]),
    );
  });
});

describe('listMine', () => {
  it('returns all of the owner’s listings across statuses and hides other sellers’ listings', async () => {
    const mine = await createListing();
    const removed = await service.removeListing({ id: mine.id, userId: SELLER._id });
    const others = await service.createListing({
      userId: OTHER._id,
      input: validInput({ title: 'Grace’s spare screen', imageIds: ['img-other'] }),
    });

    const rows = await service.listMine({ userId: SELLER._id });
    expect(rows.map((row) => row.id)).toEqual([removed.id]);
    expect(rows[0].status).toBe('removed');
    expect(rows.map((row) => row.id)).not.toContain(others.id);
  });
});

describe('getFacets', () => {
  it('lists filter choices from active listings only', async () => {
    await seedBaseListings();
    await service.createListing({
      userId: OTHER._id,
      input: validInput({
        title: 'Removed listing with unique brand',
        brand: 'Sony',
        pricePence: 99000,
        imageIds: ['img-other'],
      }),
    });
    const hidden = await repositories.listings.findOne({ brand: 'Sony' });
    await repositories.listings.update(hidden._id, { status: 'removed' });

    const facets = await service.getFacets();
    expect(facets).toEqual({
      categories: ['phone', 'laptop', 'tablet', 'other'],
      conditions: ['like-new', 'good', 'fair', 'for-parts'],
      brands: ['Apple', 'Samsung'],
      models: ['Galaxy S21', 'iPad Air 4', 'iPhone 13', 'MacBook Air M1'],
      priceRange: { minPence: 1200, maxPence: 8500 },
    });
  });

  it('returns an empty price range when nothing is active', async () => {
    const facets = await service.getFacets();
    expect(facets.brands).toEqual([]);
    expect(facets.models).toEqual([]);
    expect(facets.priceRange).toBeNull();
  });
});

describe('reports', () => {
  it('creates an open report on a visible listing', async () => {
    const listing = await createListing();
    const submittedAt = clock.toISOString();
    const report = await service.createReport({
      listingId: listing.id,
      userId: OTHER._id,
      input: { reason: 'misleading', details: 'Photo shows a different phone model.' },
    });

    expect(report).toMatchObject({
      id: expect.any(String),
      targetType: 'listing',
      targetId: listing.id,
      reporterId: OTHER._id,
      reason: 'misleading',
      details: 'Photo shows a different phone model.',
      status: 'open',
      resolvedBy: null,
      resolvedAt: null,
      resolution: null,
      createdAt: submittedAt,
    });
    expect(report).not.toHaveProperty('_id');
    const stored = await repositories.reports.findById(report.id);
    expect(stored.status).toBe('open');
  });

  it('validates report details and rejects unknown or removed listings', async () => {
    const listing = await createListing();
    const invalid = await expectListingError(
      service.createReport({
        listingId: listing.id,
        userId: OTHER._id,
        input: { reason: 'misleading', details: 'x' },
      }),
      422,
      'validation_error',
    );
    expect(invalid.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'details' })]),
    );

    await expectListingError(
      service.createReport({
        listingId: 'nope',
        userId: OTHER._id,
        input: { reason: 'fraud', details: 'Seller asked for payment off platform.' },
      }),
      404,
      'not_found',
    );

    await service.removeListing({ id: listing.id, userId: SELLER._id });
    await expectListingError(
      service.createReport({
        listingId: listing.id,
        userId: OTHER._id,
        input: { reason: 'fraud', details: 'Seller asked for payment off platform.' },
      }),
      404,
      'not_found',
    );
  });

  it('lists reports for admins with listing and reporter summaries', async () => {
    const listing = await createListing();
    const report = await service.createReport({
      listingId: listing.id,
      userId: OTHER._id,
      input: { reason: 'fraud', details: 'Seller asked for payment off platform.' },
    });
    advance(5000);

    await expectListingError(service.listReports({ actor: SELLER }), 403, 'forbidden');

    const reports = await service.listReports({ actor: ADMIN });
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      id: report.id,
      status: 'open',
      reporter: { id: OTHER._id, displayName: 'Grace Hopper', email: 'grace@ucl.ac.uk' },
      target: { id: listing.id, title: listing.title, status: 'active', sellerId: SELLER._id },
    });

    await service.resolveReport({
      id: report.id,
      actor: ADMIN,
      input: { resolution: 'dismissed', note: 'The listing matches its photos.', removeListing: false },
    });
    expect((await service.listReports({ actor: ADMIN, status: 'open' })).length).toBe(0);
    expect((await service.listReports({ actor: ADMIN, status: 'dismissed' })).length).toBe(1);
  });

  it('resolves a report by dismissal or by removing the listing, once only', async () => {
    const listing = await createListing();
    const report = await service.createReport({
      listingId: listing.id,
      userId: OTHER._id,
      input: { reason: 'misleading', details: 'The screen has burn-in that is not disclosed.' },
    });

    await expectListingError(
      service.resolveReport({
        id: report.id,
        actor: OTHER,
        input: { resolution: 'dismissed', note: 'Not an admin.', removeListing: false },
      }),
      403,
      'forbidden',
    );
    await expectListingError(
      service.resolveReport({
        id: 'nope',
        actor: ADMIN,
        input: { resolution: 'dismissed', note: 'Missing report.', removeListing: false },
      }),
      404,
      'not_found',
    );

    const resolved = await service.resolveReport({
      id: report.id,
      actor: ADMIN,
      input: { resolution: 'actioned', note: 'Burn-in is visible in the photos.', removeListing: true },
    });
    expect(resolved).toMatchObject({
      id: report.id,
      status: 'actioned',
      resolvedBy: ADMIN._id,
      resolvedAt: resolved.resolvedAt,
      resolution: 'Burn-in is visible in the photos.',
    });

    const removed = await repositories.listings.findById(listing.id);
    expect(removed.status).toBe('removed');
    expect(removed.moderation).toMatchObject({ state: 'removed', by: ADMIN._id });
    expect(removed.moderation.reason).toContain('Burn-in is visible in the photos.');

    const audit = await repositories.auditLog.findMany({ targetId: listing.id });
    expect(audit.some((entry) => entry.action === 'listing.remove')).toBe(true);
    const reportAudit = await repositories.auditLog.findMany({ targetId: report.id });
    expect(reportAudit.some((entry) => entry.action === 'report.resolve')).toBe(true);

    await expectListingError(
      service.resolveReport({
        id: report.id,
        actor: ADMIN,
        input: { resolution: 'dismissed', note: 'Already resolved.', removeListing: false },
      }),
      409,
      'invalid_transition',
    );
  });

  it('dismisses a report without touching the listing', async () => {
    const listing = await createListing();
    const report = await service.createReport({
      listingId: listing.id,
      userId: OTHER._id,
      input: { reason: 'other', details: 'Price seems higher than new.' },
    });
    const resolved = await service.resolveReport({
      id: report.id,
      actor: ADMIN,
      input: { resolution: 'dismissed', note: 'Price is set by the seller.', removeListing: false },
    });
    expect(resolved.status).toBe('dismissed');
    const stored = await repositories.listings.findById(listing.id);
    expect(stored.status).toBe('active');
  });
});

describe('admin moderation', () => {
  it('lists every listing status for admins only', async () => {
    const fixture = await seedBaseListings();
    await expectListingError(service.listAdmin({ actor: SELLER }), 403, 'forbidden');

    const all = await service.listAdmin({ actor: ADMIN });
    expect(all).toHaveLength(7);
    for (const row of all) {
      expect(row.seller).toMatchObject({ id: SELLER._id, displayName: 'Ada Lovelace' });
    }

    const sold = await service.listAdmin({ actor: ADMIN, status: 'sold' });
    expect(sold.map((row) => row.id)).toEqual([fixture.sold.id]);
  });

  it('removes a listing with a reason, notifies the seller and writes an audit entry', async () => {
    const listing = await createListing();
    await expectListingError(
      service.adminRemove({ id: listing.id, actor: SELLER, reason: 'Counterfeit part.' }),
      403,
      'forbidden',
    );
    await expectListingError(
      service.adminRemove({ id: 'nope', actor: ADMIN, reason: 'Counterfeit part.' }),
      404,
      'not_found',
    );
    await expectListingError(
      service.adminRemove({ id: listing.id, actor: ADMIN, reason: 'bad' }),
      422,
      'invalid_reason',
    );

    const removed = await service.adminRemove({
      id: listing.id,
      actor: ADMIN,
      reason: 'Photos show a different model.',
    });
    expect(removed).toMatchObject({
      id: listing.id,
      status: 'removed',
      moderation: {
        state: 'removed',
        reason: 'Photos show a different model.',
        by: ADMIN._id,
        at: removed.updatedAt,
      },
      seller: { id: SELLER._id, displayName: 'Ada Lovelace' },
    });

    const notifications = await repositories.notifications.findMany({ userId: SELLER._id });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      type: 'listing_removed',
      title: 'Your listing was removed',
      link: '/account/listings',
      readAt: null,
    });
    expect(notifications[0].body).toContain('Photos show a different model.');
    expect(notifications[0].body).toContain(listing.title);

    const audit = await repositories.auditLog.findMany({ targetId: listing.id });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorId: ADMIN._id,
      action: 'listing.remove',
      targetType: 'listing',
      targetId: listing.id,
      at: removed.updatedAt,
    });
    expect(audit[0].summary).toContain('Photos show a different model.');

    const again = await service.adminRemove({
      id: listing.id,
      actor: ADMIN,
      reason: 'Photos show a different model.',
    });
    expect(again.status).toBe('removed');
    expect(await repositories.auditLog.count({ targetId: listing.id })).toBe(1);
    expect(await repositories.notifications.count({ userId: SELLER._id })).toBe(1);
  });

  it('restores a removed listing, notifies the seller and audits the change', async () => {
    const listing = await createListing();
    await expectListingError(
      service.adminRestore({ id: listing.id, actor: ADMIN }),
      409,
      'invalid_transition',
    );
    await expectListingError(
      service.adminRestore({ id: listing.id, actor: SELLER }),
      403,
      'forbidden',
    );
    await expectListingError(service.adminRestore({ id: 'nope', actor: ADMIN }), 404, 'not_found');

    await service.adminRemove({ id: listing.id, actor: ADMIN, reason: 'Photos show a different model.' });
    advance(5000);
    const restored = await service.adminRestore({ id: listing.id, actor: ADMIN });

    expect(restored).toMatchObject({
      id: listing.id,
      status: 'active',
      moderation: { state: 'none', reason: null, by: ADMIN._id, at: restored.updatedAt },
    });

    const notifications = await repositories.notifications.findMany({
      userId: SELLER._id,
      type: 'listing_restored',
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      title: 'Your listing is live again',
      link: '/account/listings',
    });
    expect(notifications[0].body).toContain(listing.title);

    const audit = await repositories.auditLog.findMany({
      targetId: listing.id,
      action: 'listing.restore',
    });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorId: ADMIN._id, targetType: 'listing' });

    const detail = await service.getListing({ id: listing.id });
    expect(detail.status).toBe('active');
  });

  it('refuses to restore a listing that has no photos left', async () => {
    const listing = await createListing();
    await service.adminRemove({ id: listing.id, actor: ADMIN, reason: 'Photos show a different model.' });
    await repositories.listings.update(listing.id, { imageIds: [] });

    await expectListingError(
      service.adminRestore({ id: listing.id, actor: ADMIN }),
      409,
      'publish_requires_image',
    );
    const stored = await repositories.listings.findById(listing.id);
    expect(stored.status).toBe('removed');
  });
});

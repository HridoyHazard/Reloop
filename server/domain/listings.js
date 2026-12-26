import {
  LISTING_STATUSES,
  PART_CATEGORIES,
  PART_CONDITIONS,
  REPORT_STATUSES,
  listingQuerySchema,
  listingSchema,
  listingUpdateSchema,
  reportResolutionSchema,
  reportSchema,
} from '../../shared/parts-validation.js';
import { notifyMatchingSavedSearches } from './saved-searches.js';

export const MARKET_PER_PAGE = 12;

const NOT_FOUND_LISTING = "We couldn't find that listing.";
const NOT_FOUND_REPORT = "We couldn't find that report.";
const FORBIDDEN_MESSAGE = 'You do not have access to this area.';
const IMMUTABLE_STATUSES = new Set(['sold', 'reserved', 'removed']);
const PUBLIC_VISIBLE_STATUSES = new Set(['active', 'reserved', 'sold']);

/** Domain error carrying the HTTP status and stable API error code. */
export class ListingError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {Array<{ field: string, message: string }>} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ListingError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

/**
 * @param {object | null | undefined} record
 */
export function toPublicListing(record) {
  if (!record) return null;
  const { _id, ...rest } = record;
  return { id: _id, ...rest };
}

function toPublicReport(record) {
  if (!record) return null;
  const { _id, ...rest } = record;
  return { id: _id, ...rest };
}

function validationDetails(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'form',
    message: issue.message,
  }));
}

function validationError(error) {
  return new ListingError(
    422,
    'validation_error',
    'Please check the highlighted details and try again.',
    validationDetails(error),
  );
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertAdmin(actor) {
  if (!actor || actor.role !== 'admin') {
    throw new ListingError(403, 'forbidden', FORBIDDEN_MESSAGE);
  }
}

function sortSpec(sort) {
  if (sort === 'price-asc') return { pricePence: 1, createdAt: -1 };
  if (sort === 'price-desc') return { pricePence: -1, createdAt: -1 };
  return { publishedAt: -1, createdAt: -1 };
}

function sortedUnique(values) {
  return [...new Set(values.filter((value) => typeof value === 'string' && value.trim()))].sort(
    (left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' }),
  );
}

/**
 * Used-parts marketplace domain service. All listing mutation, ownership,
 * moderation, report and facet rules live here; routes only translate HTTP.
 *
 * @param {{
 *   repositories: {
 *     listings: object,
 *     images: object,
 *     users: object,
 *     reports: object,
 *     notifications: object,
 *     auditLog: object,
 *   },
 *   now?: () => Date,
 * }} deps
 */
export function createListingService({ repositories, now = () => new Date() }) {
  const { listings, images, users, reports, notifications, auditLog } = repositories;

  function sellerFromUser(sellerId, user) {
    return {
      id: sellerId,
      displayName: user?.displayName ?? 'ReLoop seller',
      memberSince: user?.createdAt ?? null,
      studentStatus: user?.studentStatus ?? null,
    };
  }

  async function sellerSummary(sellerId) {
    const user = await users.findById(sellerId);
    return sellerFromUser(sellerId, user);
  }

  async function withSeller(record) {
    return { ...toPublicListing(record), seller: await sellerSummary(record.sellerId) };
  }

  async function withSellers(records) {
    const sellerIds = [...new Set(records.map((record) => record.sellerId).filter(Boolean))];
    const rows =
      sellerIds.length > 0 ? await users.findMany({ _id: { $in: sellerIds } }) : [];
    const sellers = new Map(rows.map((user) => [user._id, user]));
    return records.map((record) => ({
      ...toPublicListing(record),
      seller: sellerFromUser(record.sellerId, sellers.get(record.sellerId)),
    }));
  }

  async function notifySeller({ userId, type, title, body, link, at }) {
    await notifications.insert({
      userId,
      type,
      title,
      body,
      link,
      readAt: null,
      createdAt: at,
    });
  }

  async function audit({ actorId, action, targetType, targetId, summary, at }) {
    await auditLog.insert({ actorId, action, targetType, targetId, summary, at });
  }

  async function assertListingImages(userId, imageIds) {
    for (const imageId of imageIds) {
      const image = await images.findById(imageId);
      const owned =
        image &&
        image.ownerId === userId &&
        image.purpose === 'listing' &&
        image.visibility === 'public';
      if (!owned) {
        throw new ListingError(
          422,
          'invalid_images',
          'Some of those photos are missing or not yours. Upload your listing photos again.',
        );
      }
    }
  }

  function immutableMessage(status, action) {
    if (status === 'sold') return `Sold listings can't be ${action}.`;
    if (status === 'reserved') {
      return `This listing is reserved while a buyer pays, so it can't be ${action}.`;
    }
    return `Removed listings can't be ${action}.`;
  }

  async function loadOwned({ id, userId }) {
    const record = await listings.findById(id);
    if (!record || record.sellerId !== userId) {
      throw new ListingError(404, 'not_found', NOT_FOUND_LISTING);
    }
    return record;
  }

  async function createListing({ userId, input }) {
    const parsed = listingSchema.safeParse(input ?? {});
    if (!parsed.success) throw validationError(parsed.error);

    const data = parsed.data;
    await assertListingImages(userId, data.imageIds);

    const at = now().toISOString();
    const inserted = await listings.insert({
      sellerId: userId,
      title: data.title,
      description: data.description,
      defects: data.defects,
      compatibility: data.compatibility,
      category: data.category,
      brand: data.brand,
      model: data.model,
      condition: data.condition,
      pricePence: data.pricePence,
      imageIds: data.imageIds,
      status: 'active',
      moderation: { state: 'none', reason: null, by: null, at: null },
      views: 0,
      publishedAt: at,
      createdAt: at,
      updatedAt: at,
    });
    await notifyMatchingSavedSearches({ repositories, listing: inserted, at });
    return toPublicListing(inserted);
  }

  async function updateListing({ id, userId, input }) {
    const record = await loadOwned({ id, userId });
    if (IMMUTABLE_STATUSES.has(record.status)) {
      throw new ListingError(409, 'invalid_transition', immutableMessage(record.status, 'edited'));
    }

    const parsed = listingUpdateSchema.safeParse(input ?? {});
    if (!parsed.success) throw validationError(parsed.error);

    const data = parsed.data;
    if (data.imageIds !== undefined) {
      await assertListingImages(userId, data.imageIds);
    }

    const patch = {};
    for (const key of [
      'title',
      'category',
      'brand',
      'model',
      'condition',
      'pricePence',
      'description',
      'defects',
      'compatibility',
      'imageIds',
    ]) {
      if (data[key] !== undefined) patch[key] = data[key];
    }
    patch.updatedAt = now().toISOString();

    const updated = await listings.update(record._id, patch);
    return toPublicListing(updated);
  }

  async function removeListing({ id, userId }) {
    const record = await loadOwned({ id, userId });
    if (record.status === 'removed') return toPublicListing(record);
    if (IMMUTABLE_STATUSES.has(record.status)) {
      throw new ListingError(409, 'invalid_transition', immutableMessage(record.status, 'removed'));
    }

    const at = now().toISOString();
    const updated = await listings.update(record._id, {
      status: 'removed',
      moderation: { state: 'removed', reason: 'Removed by seller', by: userId, at },
      updatedAt: at,
    });
    return toPublicListing(updated);
  }

  async function getListing({ id }) {
    const record = await listings.findById(id);
    if (!record || !PUBLIC_VISIBLE_STATUSES.has(record.status)) {
      throw new ListingError(404, 'not_found', NOT_FOUND_LISTING);
    }

    const updated = await listings.update(record._id, { views: (record.views ?? 0) + 1 });
    return withSeller(updated);
  }

  async function listListings({ query = {} } = {}) {
    const parsed = listingQuerySchema.safeParse(query ?? {});
    if (!parsed.success) throw validationError(parsed.error);

    const data = parsed.data;
    const filter = { status: 'active' };
    if (data.category) filter.category = data.category;
    if (data.brand) {
      filter.brand = { $regex: `^${escapeRegex(data.brand)}$`, $options: 'i' };
    }
    if (data.model) {
      filter.model = { $regex: `^${escapeRegex(data.model)}$`, $options: 'i' };
    }
    if (data.condition) filter.condition = data.condition;
    if (data.minPrice !== undefined || data.maxPrice !== undefined) {
      const priceRange = {};
      if (data.minPrice !== undefined) priceRange.$gte = data.minPrice;
      if (data.maxPrice !== undefined) priceRange.$lte = data.maxPrice;
      filter.pricePence = priceRange;
    }
    if (data.q) {
      const escaped = escapeRegex(data.q);
      filter.$or = ['title', 'description', 'brand', 'model'].map((field) => ({
        [field]: { $regex: escaped, $options: 'i' },
      }));
    }

    const total = await listings.count(filter);
    const totalPages = Math.ceil(total / MARKET_PER_PAGE);
    const rows = await listings.findMany(filter, {
      sort: sortSpec(data.sort),
      skip: (data.page - 1) * MARKET_PER_PAGE,
      limit: MARKET_PER_PAGE,
    });
    const enriched = await withSellers(rows);

    return {
      listings: enriched,
      meta: { total, page: data.page, perPage: MARKET_PER_PAGE, totalPages },
    };
  }

  async function listMine({ userId }) {
    const rows = await listings.findMany({ sellerId: userId }, { sort: { createdAt: -1 } });
    return rows.map(toPublicListing);
  }

  async function getFacets() {
    const rows = await listings.findMany({ status: 'active' });
    const prices = rows
      .map((row) => row.pricePence)
      .filter((price) => Number.isFinite(price));

    return {
      categories: [...PART_CATEGORIES],
      conditions: [...PART_CONDITIONS],
      brands: sortedUnique(rows.map((row) => row.brand)),
      models: sortedUnique(rows.map((row) => row.model)),
      priceRange:
        prices.length > 0
          ? { minPence: Math.min(...prices), maxPence: Math.max(...prices) }
          : null,
    };
  }

  async function createReport({ listingId, userId, input }) {
    const parsed = reportSchema.safeParse(input ?? {});
    if (!parsed.success) throw validationError(parsed.error);

    const listing = await listings.findById(listingId);
    if (!listing || !PUBLIC_VISIBLE_STATUSES.has(listing.status)) {
      throw new ListingError(404, 'not_found', NOT_FOUND_LISTING);
    }

    const inserted = await reports.insert({
      targetType: 'listing',
      targetId: listingId,
      reporterId: userId,
      reason: parsed.data.reason,
      details: parsed.data.details,
      status: 'open',
      createdAt: now().toISOString(),
      resolvedBy: null,
      resolvedAt: null,
      resolution: null,
    });
    return toPublicReport(inserted);
  }

  async function reportWithContext(record) {
    const [enriched] = await reportsWithContext([record]);
    return enriched;
  }

  async function reportsWithContext(records) {
    const listingIds = [...new Set(records.map((record) => record.targetId).filter(Boolean))];
    const reporterIds = [...new Set(records.map((record) => record.reporterId).filter(Boolean))];
    const [listingRows, reporterRows] = await Promise.all([
      listingIds.length > 0
        ? listings.findMany({ _id: { $in: listingIds } })
        : Promise.resolve([]),
      reporterIds.length > 0
        ? users.findMany({ _id: { $in: reporterIds } })
        : Promise.resolve([]),
    ]);
    const listingsById = new Map(listingRows.map((listing) => [listing._id, listing]));
    const reportersById = new Map(reporterRows.map((reporter) => [reporter._id, reporter]));

    return records.map((record) => {
      const listing = listingsById.get(record.targetId);
      const reporter = reportersById.get(record.reporterId);
      return {
        ...toPublicReport(record),
        target: listing
          ? {
              id: listing._id,
              title: listing.title,
              sellerId: listing.sellerId,
              status: listing.status,
              pricePence: listing.pricePence,
            }
          : null,
        reporter: reporter
          ? { id: reporter._id, displayName: reporter.displayName, email: reporter.email }
          : null,
      };
    });
  }

  async function listReports({ actor, status } = {}) {
    assertAdmin(actor);
    const filter = {};
    if (status && REPORT_STATUSES.includes(status)) filter.status = status;
    const rows = await reports.findMany(filter, { sort: { createdAt: -1 } });
    return reportsWithContext(rows);
  }

  async function resolveReport({ id, actor, input }) {
    assertAdmin(actor);
    const parsed = reportResolutionSchema.safeParse(input ?? {});
    if (!parsed.success) throw validationError(parsed.error);

    const record = await reports.findById(id);
    if (!record) throw new ListingError(404, 'not_found', NOT_FOUND_REPORT);
    if (record.status !== 'open') {
      throw new ListingError(409, 'invalid_transition', 'This report has already been resolved.');
    }

    const data = parsed.data;
    const at = now().toISOString();

    if (data.removeListing) {
      const target = await listings.findById(record.targetId);
      if (target && target.status !== 'removed') {
        const reason =
          data.note.length >= 5 ? data.note : `Removed following a report: ${data.note}`;
        await adminRemove({ id: target._id, actor, reason });
      }
    }

    const updated = await reports.update(record._id, {
      status: data.resolution,
      resolvedBy: actor._id,
      resolvedAt: at,
      resolution: data.note,
    });
    await audit({
      actorId: actor._id,
      action: 'report.resolve',
      targetType: 'report',
      targetId: record._id,
      summary: `Resolved report ${record._id} as ${data.resolution}`,
      at,
    });

    return reportWithContext(updated);
  }

  async function listAdmin({ actor, status } = {}) {
    assertAdmin(actor);
    const filter = {};
    if (status && LISTING_STATUSES.includes(status)) filter.status = status;
    const rows = await listings.findMany(filter, { sort: { createdAt: -1 } });
    return withSellers(rows);
  }

  async function adminRemove({ id, actor, reason }) {
    assertAdmin(actor);
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (cleanReason.length < 5 || cleanReason.length > 500) {
      throw new ListingError(422, 'invalid_reason', 'Give a short reason the seller can act on.');
    }

    const record = await listings.findById(id);
    if (!record) throw new ListingError(404, 'not_found', NOT_FOUND_LISTING);
    if (record.status === 'removed') return withSeller(record);
    if (record.status === 'sold' || record.status === 'reserved') {
      throw new ListingError(
        409,
        'invalid_transition',
        'This listing is sold or reserved for a buyer, so it cannot be removed.',
      );
    }

    const at = now().toISOString();
    const updated = await listings.update(record._id, {
      status: 'removed',
      moderation: { state: 'removed', reason: cleanReason, by: actor._id, at },
      updatedAt: at,
    });

    await notifySeller({
      userId: record.sellerId,
      type: 'listing_removed',
      title: 'Your listing was removed',
      body: `We removed "${record.title}" from the marketplace: ${cleanReason}`,
      link: '/account/listings',
      at,
    });
    await audit({
      actorId: actor._id,
      action: 'listing.remove',
      targetType: 'listing',
      targetId: record._id,
      summary: `Removed listing "${record.title}": ${cleanReason}`,
      at,
    });

    return withSeller(updated);
  }

  async function adminRestore({ id, actor }) {
    assertAdmin(actor);
    const record = await listings.findById(id);
    if (!record) throw new ListingError(404, 'not_found', NOT_FOUND_LISTING);
    if (record.status !== 'removed') {
      throw new ListingError(409, 'invalid_transition', 'Only a removed listing can be restored.');
    }
    if (!Array.isArray(record.imageIds) || record.imageIds.length === 0) {
      throw new ListingError(
        409,
        'publish_requires_image',
        'Add at least one photo before this listing can go live again.',
      );
    }

    const at = now().toISOString();
    const updated = await listings.update(record._id, {
      status: 'active',
      moderation: { state: 'none', reason: null, by: actor._id, at },
      publishedAt: record.publishedAt ?? at,
      updatedAt: at,
    });

    await notifySeller({
      userId: record.sellerId,
      type: 'listing_restored',
      title: 'Your listing is live again',
      body: `"${record.title}" is back on the used parts marketplace.`,
      link: '/account/listings',
      at,
    });
    await audit({
      actorId: actor._id,
      action: 'listing.restore',
      targetType: 'listing',
      targetId: record._id,
      summary: `Restored listing "${record.title}"`,
      at,
    });
    await notifyMatchingSavedSearches({ repositories, listing: updated, at });

    return withSeller(updated);
  }

  return {
    createListing,
    updateListing,
    removeListing,
    getListing,
    listListings,
    listMine,
    getFacets,
    createReport,
    listReports,
    resolveReport,
    listAdmin,
    adminRemove,
    adminRestore,
  };
}

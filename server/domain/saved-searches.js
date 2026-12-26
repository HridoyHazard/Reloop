import { savedSearchSchema } from '../../shared/parts-validation.js';
import { formatGBP } from '../../shared/pricing.js';
import {
  SAVED_SEARCH_LIMIT,
  cleanSavedSearchFilters,
  describeSavedSearch,
  savedSearchMatchesListing,
} from '../../shared/saved-searches.js';

const NOT_FOUND_SAVED_SEARCH = "We couldn't find that saved search.";

export class SavedSearchError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {Array<{ field: string, message: string }>} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'SavedSearchError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

function validationError(error) {
  return new SavedSearchError(
    422,
    'validation_error',
    'Please check the highlighted details and try again.',
    error.issues.map((issue) => ({
      field: issue.path.join('.') || 'filters',
      message: issue.message,
    })),
  );
}

export function toPublicSavedSearch(record) {
  if (!record) return null;
  const filters = cleanSavedSearchFilters(record.filters);
  return {
    id: record._id,
    filters,
    summary: describeSavedSearch(filters),
    createdAt: record.createdAt,
  };
}

/**
 * Saved-search domain service. Searches belong to one signed-in buyer and
 * store only normalised filter choices; sort and page are never persisted.
 *
 * @param {{ repositories: { savedSearches: object }, now?: () => Date }} deps
 */
export function createSavedSearchService({ repositories, now = () => new Date() }) {
  const { savedSearches } = repositories;

  async function listForUser({ userId }) {
    const rows = await savedSearches.findMany({ userId }, { sort: { createdAt: -1 } });
    return rows.map(toPublicSavedSearch);
  }

  async function createForUser({ userId, input }) {
    const parsed = savedSearchSchema.safeParse(input ?? {});
    if (!parsed.success) throw validationError(parsed.error);

    const total = await savedSearches.count({ userId });
    if (total >= SAVED_SEARCH_LIMIT) {
      throw new SavedSearchError(
        409,
        'saved_search_limit',
        `You can save up to ${SAVED_SEARCH_LIMIT} searches. Delete one before adding another.`,
      );
    }

    const filters = cleanSavedSearchFilters(parsed.data);
    const inserted = await savedSearches.insert({
      userId,
      filters,
      createdAt: now().toISOString(),
    });
    return toPublicSavedSearch(inserted);
  }

  async function removeForUser({ id, userId }) {
    const record = await savedSearches.findById(id);
    if (!record || record.userId !== userId) {
      throw new SavedSearchError(404, 'not_found', NOT_FOUND_SAVED_SEARCH);
    }
    await savedSearches.delete(record._id);
  }

  return { listForUser, createForUser, removeForUser };
}

/**
 * Fans out one in-app notification per buyer when a listing becomes publicly
 * active. A buyer with several matching saved searches is only notified once
 * for the same listing, and sellers never receive an alert for their own part.
 *
 * @param {{
 *   repositories: { savedSearches?: object, notifications: object },
 *   listing: object,
 *   at: string,
 * }} input
 */
export async function notifyMatchingSavedSearches({ repositories, listing, at }) {
  const { savedSearches, notifications } = repositories;
  if (!savedSearches || !notifications || !listing) return [];

  const listingId = listing._id ?? listing.id;
  if (!listingId) return [];

  const searches = await savedSearches.findMany({});
  const link = `/market/${listingId}`;
  const candidates = new Map();

  for (const search of searches) {
    if (!search?.userId || search.userId === listing.sellerId) continue;
    if (candidates.has(search.userId)) continue;
    if (!savedSearchMatchesListing(search.filters, listing)) continue;
    candidates.set(search.userId, describeSavedSearch(search.filters));
  }

  if (candidates.size === 0) return [];

  // One query and one batched insert replace an N+1 lookup/insert loop when a
  // popular new listing matches many saved searches.
  const userIds = [...candidates.keys()];
  const existing = await notifications.findMany({
    userId: { $in: userIds },
    type: 'saved_search_match',
    link,
  });
  const alreadyNotified = new Set(existing.map((notification) => notification.userId));

  const pending = [];
  for (const [userId, summary] of candidates) {
    if (alreadyNotified.has(userId)) continue;
    pending.push({
      userId,
      type: 'saved_search_match',
      title: 'A new part matches your saved search',
      body: `"${listing.title}" (${formatGBP(listing.pricePence)}) matches your saved search "${summary}" and is now live on the used parts marketplace.`,
      link,
      readAt: null,
      createdAt: at,
    });
  }

  if (pending.length === 0) return [];
  return notifications.insertMany(pending);
}

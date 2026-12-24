import { request, requestWithMeta } from './api';
import type {
  CheckoutSessionResult,
  ImageRecord,
  Listing,
  ListingInput,
  ListingPageMeta,
  ListingQuery,
  MarketFacets,
  Report,
  SavedSearch,
  SavedSearchFilters,
} from '../types';

export async function listListings(
  query: ListingQuery = {},
): Promise<{ listings: Listing[]; meta: ListingPageMeta }> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  const result = await requestWithMeta<{ listings: Listing[] }, ListingPageMeta>(
    `/api/market/listings${qs ? `?${qs}` : ''}`,
  );
  return {
    listings: result.data.listings,
    meta: result.meta ?? {
      total: result.data.listings.length,
      page: 1,
      perPage: result.data.listings.length,
      totalPages: 1,
    },
  };
}

export async function getMarketFacets(): Promise<MarketFacets> {
  return request<MarketFacets>('/api/market/filters');
}

export async function getListing(id: string): Promise<Listing> {
  const { listing } = await request<{ listing: Listing }>(
    `/api/market/listings/${encodeURIComponent(id)}`,
  );
  return listing;
}

export async function listMyListings(): Promise<Listing[]> {
  const { listings } = await request<{ listings: Listing[] }>('/api/market/listings/mine');
  return listings;
}

export async function createListing(input: ListingInput): Promise<Listing> {
  const { listing } = await request<{ listing: Listing }>('/api/market/listings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return listing;
}

export async function updateListing(
  id: string,
  input: Partial<ListingInput>,
): Promise<Listing> {
  const { listing } = await request<{ listing: Listing }>(
    `/api/market/listings/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
  return listing;
}

export async function removeListing(id: string): Promise<void> {
  await request<void>(`/api/market/listings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function reportListing(
  id: string,
  input: { reason: string; details: string },
): Promise<Report> {
  const { report } = await request<{ report: Report }>(
    `/api/market/listings/${encodeURIComponent(id)}/report`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return report;
}

export async function uploadImage(file: File, purpose: 'listing' | 'tradein'): Promise<ImageRecord> {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('image', file);
  const { image } = await request<{ image: ImageRecord }>('/api/images', {
    method: 'POST',
    body: form,
  });
  return image;
}

export async function deleteImage(id: string): Promise<void> {
  await request<void>(`/api/images/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listSavedSearches(): Promise<SavedSearch[]> {
  const { savedSearches } = await request<{ savedSearches: SavedSearch[] }>('/api/saved-searches');
  return savedSearches;
}

export async function createSavedSearch(filters: SavedSearchFilters): Promise<SavedSearch> {
  const { savedSearch } = await request<{ savedSearch: SavedSearch }>('/api/saved-searches', {
    method: 'POST',
    body: JSON.stringify(filters),
  });
  return savedSearch;
}

export async function deleteSavedSearch(id: string): Promise<void> {
  await request<void>(`/api/saved-searches/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export type { CheckoutSessionResult };

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  Camera,
  CircleAlert,
  PackageSearch,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { EmptyState } from '../../components/parts/EmptyState';
import { FilterBar, type ActiveFilter } from '../../components/parts/FilterBar';
import { ListingCard } from '../../components/parts/ListingCard';
import { SkeletonCards } from '../../components/parts/SkeletonCards';
import { SavedSearchPanel } from '../../components/market/SavedSearchPanel';
import { getMarketFacets, listListings } from '../../lib/api-market';
import { PART_CATEGORY_OPTIONS, partCategoryLabel, partConditionLabel } from '../../lib/exchange';
import {
  MARKET_CONDITIONS,
  MARKET_CATEGORIES,
  MARKET_SORT_OPTIONS,
  SEARCH_TEXT_MAX_LENGTH,
  hasBrowseFilters,
  listingQueryFromParams,
  loginNextForMarket,
  parsePriceInputs,
  penceToPoundsInput,
  priceFilterLabel,
  savedSearchFiltersFromQuery,
  type MarketBrowseQuery,
} from '../../lib/market';
import { usePageTitle } from '../../lib/usePageTitle';
import type { Listing, ListingPageMeta, MarketFacets } from '../../types';

interface Result {
  key: string;
  listings: Listing[];
  meta: ListingPageMeta | null;
  error: boolean;
  errorMessage: string;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function includeCurrent(options: string[], current: string | undefined): string[] {
  if (!current || options.includes(current)) return options;
  return [current, ...options];
}

export function MarketPage() {
  usePageTitle('Used parts marketplace — ReLoop Tech');
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const paramString = params.toString();
  const query = useMemo<MarketBrowseQuery>(
    () => listingQueryFromParams(new URLSearchParams(paramString)),
    [paramString],
  );
  const queryKey = JSON.stringify(query);

  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const [facets, setFacets] = useState<MarketFacets | null>(null);
  const [facetsError, setFacetsError] = useState(false);
  const [facetsAttempt, setFacetsAttempt] = useState(0);

  // Uncontrolled inputs are keyed by the applied URL value, so navigation and
  // "Clear all" reset the drafts without a state-sync effect.
  const priceSignature = `${query.minPrice ?? ''}|${query.maxPrice ?? ''}`;
  const [priceErrorState, setPriceErrorState] = useState<{
    message: string;
    signature: string;
  } | null>(null);
  const priceError =
    priceErrorState && priceErrorState.signature === priceSignature
      ? priceErrorState.message
      : null;

  useEffect(() => {
    let active = true;
    getMarketFacets()
      .then((data) => {
        if (active) {
          setFacets(data);
          setFacetsError(false);
        }
      })
      .catch(() => {
        if (active) setFacetsError(true);
      });
    return () => {
      active = false;
    };
  }, [facetsAttempt]);

  useEffect(() => {
    let active = true;
    const key = queryKey;
    const request: MarketBrowseQuery = JSON.parse(queryKey) as MarketBrowseQuery;
    listListings({
      q: request.q,
      category: request.category,
      brand: request.brand,
      model: request.model,
      condition: request.condition,
      minPrice: request.minPrice,
      maxPrice: request.maxPrice,
      sort: request.sort,
      page: request.page,
    })
      .then((data) => {
        if (active) {
          setResult({
            key,
            listings: data.listings,
            meta: data.meta,
            error: false,
            errorMessage: '',
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setResult({
            key,
            listings: [],
            meta: null,
            error: true,
            errorMessage: errorText(
              error,
              "We couldn't load listings right now. Check your connection and try again.",
            ),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [queryKey, retry]);

  function updateParams(
    changes: Record<string, string | null | undefined>,
    options: { resetPage?: boolean; replace?: boolean } = {},
  ) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === '') next.delete(name);
      else next.set(name, value);
    }
    if (options.resetPage !== false) next.delete('page');
    setPriceErrorState(null);
    setParams(next, { replace: options.replace ?? true });
  }

  function onSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get('q');
    const value = typeof raw === 'string' ? raw : '';
    const trimmed = value.trim().slice(0, SEARCH_TEXT_MAX_LENGTH);
    updateParams({ q: trimmed || null });
  }

  function onPriceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const minRaw = data.get('minPrice');
    const maxRaw = data.get('maxPrice');
    const minText = typeof minRaw === 'string' ? minRaw : '';
    const maxText = typeof maxRaw === 'string' ? maxRaw : '';
    const parsed = parsePriceInputs(minText, maxText);
    if (!parsed.ok) {
      setPriceErrorState({
        message: parsed.message ?? 'Check the price range and try again.',
        signature: priceSignature,
      });
      return;
    }
    setPriceErrorState(null);
    updateParams({
      minPrice: parsed.minPrice !== undefined ? String(parsed.minPrice) : null,
      maxPrice: parsed.maxPrice !== undefined ? String(parsed.maxPrice) : null,
    });
  }

  function removeFilter(key: string) {
    if (key === 'price') {
      updateParams({ minPrice: null, maxPrice: null });
      return;
    }
    updateParams({ [key]: null });
  }

  function clearAll() {
    setPriceErrorState(null);
    setParams(new URLSearchParams(), { replace: true });
  }

  function goToPage(page: number) {
    updateParams({ page: page > 1 ? String(page) : null }, { resetPage: false, replace: false });
  }

  const current = result?.key === queryKey ? result : null;
  const loading = !current;
  const categoryOptions = facets?.categories?.length
    ? facets.categories
    : MARKET_CATEGORIES;
  const conditionOptions = facets?.conditions?.length
    ? facets.conditions
    : MARKET_CONDITIONS;
  const brandOptions = includeCurrent(facets?.brands ?? [], query.brand);
  const modelOptions = includeCurrent(facets?.models ?? [], query.model);

  const priceLabel = priceFilterLabel(query.minPrice, query.maxPrice);
  const activeFilters: ActiveFilter[] = [];
  if (query.q) activeFilters.push({ key: 'q', label: `Search: ${query.q}` });
  if (query.category) {
    activeFilters.push({ key: 'category', label: `Category: ${partCategoryLabel(query.category)}` });
  }
  if (query.brand) activeFilters.push({ key: 'brand', label: `Brand: ${query.brand}` });
  if (query.model) activeFilters.push({ key: 'model', label: `Model: ${query.model}` });
  if (query.condition) {
    activeFilters.push({ key: 'condition', label: `Condition: ${partConditionLabel(query.condition)}` });
  }
  if (priceLabel) activeFilters.push({ key: 'price', label: priceLabel });

  const hasFilters = hasBrowseFilters(query);
  const currentPage = current?.meta?.page ?? query.page;
  const totalPages = current?.meta?.totalPages ?? 1;

  return (
    <>
      <section className="mp-hero">
        <div className="container mp-hero__grid">
          <div className="mp-hero__copy">
            <p className="eyebrow">Peer-to-peer marketplace</p>
            <h1>Used parts marketplace</h1>
            <p className="mp-hero__lede">
              Buy pre-owned phone and laptop parts from students, or list your own spare parts
              with real photos and an honest description. Every listing shows its condition and
              disclosed defects before you buy.
            </p>
            <div className="mp-hero__actions">
              <Link to="/market/new" className="btn btn--primary">
                List a part
              </Link>
              <Link to="/exchange/parts" className="btn btn--outline">
                Browse exchange parts
              </Link>
            </div>
          </div>
          <aside className="mp-hero__card" aria-labelledby="market-hero-card-title">
            <p className="eyebrow eyebrow--lime">A clearer way to buy used</p>
            <h2 id="market-hero-card-title">See the part. See the faults. Then decide.</h2>
            <ul className="mp-hero__facts">
              <li>
                <Camera size={17} aria-hidden="true" />
                Real seller photos — never stock or AI images
              </li>
              <li>
                <Tag size={17} aria-hidden="true" />
                Condition and defects disclosed before checkout
              </li>
              <li>
                <ShieldCheck size={17} aria-hidden="true" />
                Payment held until you confirm receipt
              </li>
            </ul>
            <p>
              Every listing belongs to a ReLoop account, so orders, messages and payouts stay
              traceable from purchase to handover.
            </p>
          </aside>
        </div>
      </section>

      <section className="section section--paper" aria-label="Browse used parts">
        <div className="container mp-stack">
          <FilterBar
            activeFilters={activeFilters}
            onRemoveFilter={removeFilter}
            onClearAll={clearAll}
            resultCount={current?.meta?.total ?? 0}
            resultNoun="listing"
            loading={loading}
          >
            <div className="market-filter">
              <form className="market-filter__search" role="search" onSubmit={onSearchSubmit}>
                <label className="filter-bar__label" htmlFor="market-q">
                  Search parts
                </label>
                <div className="market-filter__search-row">
                  <input
                    key={query.q ?? ''}
                    id="market-q"
                    name="q"
                    type="search"
                    className="mp-input"
                    placeholder="e.g. iPhone screen, battery"
                    maxLength={SEARCH_TEXT_MAX_LENGTH}
                    defaultValue={query.q ?? ''}
                  />
                  <button type="submit" className="btn btn--primary btn--sm">
                    <Search size={16} aria-hidden="true" />
                    Search
                  </button>
                </div>
              </form>

              <div className="filter-bar__row market-filter__selects">
                <label className="filter-bar__group">
                  <span className="filter-bar__label">Category</span>
                  <select
                    className="mp-select"
                    value={query.category ?? ''}
                    onChange={(event) => updateParams({ category: event.target.value || null })}
                  >
                    <option value="">All categories</option>
                    {categoryOptions.map((category) => (
                      <option key={category} value={category}>
                        {PART_CATEGORY_OPTIONS.find((option) => option.value === category)?.label ??
                          partCategoryLabel(category)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="filter-bar__group">
                  <span className="filter-bar__label">Condition</span>
                  <select
                    className="mp-select"
                    value={query.condition ?? ''}
                    onChange={(event) => updateParams({ condition: event.target.value || null })}
                  >
                    <option value="">Any condition</option>
                    {conditionOptions.map((condition) => (
                      <option key={condition} value={condition}>
                        {partConditionLabel(condition)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="filter-bar__group">
                  <span className="filter-bar__label">Brand</span>
                  <select
                    className="mp-select"
                    value={query.brand ?? ''}
                    onChange={(event) => updateParams({ brand: event.target.value || null })}
                  >
                    <option value="">All brands</option>
                    {brandOptions.map((brand) => (
                      <option key={brand} value={brand}>
                        {brand}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="filter-bar__group">
                  <span className="filter-bar__label">Model</span>
                  <select
                    className="mp-select"
                    value={query.model ?? ''}
                    onChange={(event) => updateParams({ model: event.target.value || null })}
                  >
                    <option value="">All models</option>
                    {modelOptions.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <form className="market-filter__price" onSubmit={onPriceSubmit} noValidate>
                <label className="filter-bar__group">
                  <span className="filter-bar__label">Min price (£)</span>
                  <input
                    key={`min-${query.minPrice ?? ''}`}
                    name="minPrice"
                    type="text"
                    inputMode="decimal"
                    className="mp-input"
                    placeholder="0"
                    defaultValue={penceToPoundsInput(query.minPrice)}
                    aria-invalid={priceError ? true : undefined}
                    aria-describedby={priceError ? 'market-price-error' : undefined}
                  />
                </label>
                <label className="filter-bar__group">
                  <span className="filter-bar__label">Max price (£)</span>
                  <input
                    key={`max-${query.maxPrice ?? ''}`}
                    name="maxPrice"
                    type="text"
                    inputMode="decimal"
                    className="mp-input"
                    placeholder="2000"
                    defaultValue={penceToPoundsInput(query.maxPrice)}
                    aria-invalid={priceError ? true : undefined}
                    aria-describedby={priceError ? 'market-price-error' : undefined}
                  />
                </label>
                <button type="submit" className="btn btn--outline btn--sm">
                  Apply price
                </button>
                {priceError ? (
                  <p id="market-price-error" className="field__error market-filter__price-error" role="alert">
                    <CircleAlert size={16} aria-hidden="true" />
                    {priceError}
                  </p>
                ) : null}
              </form>

              {facetsError ? (
                <p className="market-filter__facets-error">
                  Some filter options couldn&apos;t be loaded.{' '}
                  <button
                    type="button"
                    className="inline-alert__action"
                    onClick={() => {
                      setFacetsError(false);
                      setFacetsAttempt((value) => value + 1);
                    }}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    Retry filter options
                  </button>
                </p>
              ) : null}
            </div>
          </FilterBar>

          <SavedSearchPanel
            filters={savedSearchFiltersFromQuery(query)}
            loginNext={loginNextForMarket(location.pathname, params)}
          />

          <div className="market-toolbar">
            <p className="market-toolbar__note">
              Real seller photos and disclosed defects on every listing.
            </p>
            <label className="filter-bar__group market-toolbar__sort">
              <span className="filter-bar__label">Sort by</span>
              <select
                className="mp-select"
                aria-label="Sort listings"
                value={query.sort}
                onChange={(event) =>
                  updateParams({
                    sort: event.target.value === 'newest' ? null : event.target.value,
                  })
                }
              >
                {MARKET_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {loading ? <SkeletonCards count={6} label="Loading listings" /> : null}

          {current?.error ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>{current.errorMessage}</p>
                <button
                  type="button"
                  className="inline-alert__action"
                  onClick={() => setRetry((value) => value + 1)}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {current && !current.error && current.listings.length === 0 ? (
            hasFilters ? (
              <EmptyState
                icon={PackageSearch}
                title="No listings match those filters"
                description="Try a different category, brand, price or condition, or clear the filters to see every part."
                action={
                  <button type="button" className="btn btn--outline" onClick={clearAll}>
                    Clear filters
                  </button>
                }
              />
            ) : (
              <EmptyState
                icon={PackageSearch}
                title="No used parts are listed yet"
                description="Be the first to list an old or unused part with real photos and an honest description."
                action={
                  <Link to="/market/new" className="btn btn--primary">
                    List a part
                  </Link>
                }
              />
            )
          ) : null}

          {current && !current.error && current.listings.length > 0 ? (
            <>
              <div className="mp-grid">
                {current.listings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} headingLevel="h2" />
                ))}
              </div>
              {current.meta && totalPages > 1 ? (
                <nav className="pagination" aria-label="Pagination">
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={currentPage <= 1}
                    onClick={() => goToPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <span className="pagination__status" aria-live="polite">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={currentPage >= totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                  >
                    Next
                  </button>
                </nav>
              ) : null}
            </>
          ) : null}
        </div>
      </section>
    </>
  );
}

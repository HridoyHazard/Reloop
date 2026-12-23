import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../components/parts/EmptyState';
import { FilterBar } from '../../components/parts/FilterBar';
import { ListingCard } from '../../components/parts/ListingCard';
import { listListings } from '../../lib/api-market';
import { usePageTitle } from '../../lib/usePageTitle';
import type { Listing, ListingPageMeta, MarketSort } from '../../types';

interface Result {
  key: string;
  listings: Listing[];
  meta: ListingPageMeta | null;
  error: boolean;
}

export function MarketPage() {
  usePageTitle('Used parts marketplace');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const sort = (params.get('sort') ?? 'newest') as MarketSort;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([q, category, sort, page, attempt]);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let active = true;
    listListings({ q, category, sort, page })
      .then((data) => {
        if (active) setResult({ key, listings: data.listings, meta: data.meta, error: false });
      })
      .catch(() => {
        if (active) setResult({ key, listings: [], meta: null, error: true });
      });
    return () => {
      active = false;
    };
  }, [key, q, category, sort, page]);

  function update(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== 'page') next.delete('page');
    setParams(next);
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update('q', String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }

  const current = result?.key === key ? result : null;
  const filters = [
    ...(q ? [{ key: 'q', label: `Search: ${q}` }] : []),
    ...(category ? [{ key: 'category', label: `Category: ${category}` }] : []),
  ];

  return (
    <div className="container section section--tight">
      <h1>Used parts marketplace</h1>
      <p>Pre-owned parts listed by students, with real photos and disclosed defects.</p>
      <p>
        <Link to="/market/new" className="btn btn--primary">List a part</Link>
      </p>

      <form onSubmit={onSearch} role="search">
        <label htmlFor="q">Search parts</label>
        <input key={q} id="q" name="q" className="input" defaultValue={q} />
        <button type="submit" className="btn btn--primary">Search</button>
      </form>

      <label htmlFor="category">Category</label>
      <select id="category" className="select" value={category} onChange={(e) => update('category', e.target.value)}>
        <option value="">All</option>
        <option value="phone">Phone</option>
        <option value="laptop">Laptop</option>
        <option value="tablet">Tablet</option>
        <option value="other">Other</option>
      </select>

      <label htmlFor="sort">Sort by</label>
      <select id="sort" className="select" value={sort} onChange={(e) => update('sort', e.target.value)}>
        <option value="newest">Newest</option>
        <option value="price-asc">Price: low to high</option>
        <option value="price-desc">Price: high to low</option>
      </select>

      {!current ? (
        <p className="muted" role="status">Loading listings…</p>
      ) : current.error ? (
        <EmptyState
          title="Listings could not be loaded"
          action={<button type="button" className="btn btn--primary" onClick={() => setAttempt(attempt + 1)}>Try again</button>}
        />
      ) : (
        <>
          <FilterBar
            activeFilters={filters}
            onRemoveFilter={(name) => update(name, '')}
            onClearAll={() => setParams({})}
            resultCount={current.meta?.total ?? 0}
            resultNoun="listing"
          />
          {current.listings.length === 0 ? (
            <EmptyState title="No listings match" description="Change your search, or list a part yourself." />
          ) : (
            <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fill, minmax(min(16rem, 100%), 1fr))' }}>
              {current.listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} headingLevel="h2" />
              ))}
            </div>
          )}
          {current.meta && current.meta.totalPages > 1 ? (
            <nav aria-label="Pagination">
              <button type="button" className="btn" disabled={page <= 1} onClick={() => update('page', String(page - 1))}>Previous</button>
              <span> Page {page} of {current.meta.totalPages} </span>
              <button type="button" className="btn" disabled={page >= current.meta.totalPages} onClick={() => update('page', String(page + 1))}>Next</button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}

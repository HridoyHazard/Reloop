import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleAlert, PackageSearch, RefreshCw } from 'lucide-react';
import type { Part, PartCategory } from '../../types';
import { listParts } from '../../lib/api-exchange';
import { PART_CATEGORY_OPTIONS, partCategoryLabel } from '../../lib/exchange';
import { usePageTitle } from '../../lib/usePageTitle';
import { FilterBar, type ActiveFilter } from '../../components/parts/FilterBar';
import { PartCard } from '../../components/parts/PartCard';
import { SkeletonCards } from '../../components/parts/SkeletonCards';
import { EmptyState } from '../../components/parts/EmptyState';

export function ExchangePartsPage() {
  usePageTitle('Exchange parts — ReLoop Tech');
  const [parts, setParts] = useState<Part[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState<PartCategory | ''>('');
  const [brand, setBrand] = useState('');

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listParts()
      .then((list) => {
        if (active) {
          setParts(list);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function retryParts() {
    setLoading(true);
    setError(false);
    setAttempt((value) => value + 1);
  }

  const brands = useMemo(() => {
    const unique = new Set(parts.map((part) => part.brand).filter(Boolean));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [parts]);

  const filtered = useMemo(
    () =>
      parts.filter((part) => {
        if (category && part.category !== category) return false;
        if (brand && part.brand !== brand) return false;
        return true;
      }),
    [parts, category, brand],
  );

  const activeFilters: ActiveFilter[] = [];
  if (category) activeFilters.push({ key: 'category', label: `Category: ${partCategoryLabel(category)}` });
  if (brand) activeFilters.push({ key: 'brand', label: `Brand: ${brand}` });

  function removeFilter(key: string) {
    if (key === 'category') setCategory('');
    if (key === 'brand') setBrand('');
  }

  function clearFilters() {
    setCategory('');
    setBrand('');
  }

  return (
    <>
      <section className="mp-hero">
        <div className="container">
          <div className="mp-hero__copy">
            <p className="eyebrow">Parts Exchange</p>
            <h1>Exchange parts</h1>
            <p className="mp-hero__lede">
              Tested ReLoop stock available for exchange. Prices are shown before your old-part
              credit, so the difference you pay after trade-in is usually much less.
            </p>
            <div className="mp-hero__actions">
              <Link to="/exchange/new" className="btn btn--primary">
                Start an exchange
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/market" className="btn btn--outline">
                Buy &amp; sell used parts
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="exchange-parts-title">
        <div className="container mp-stack">
          <div className="mp-row mp-row--between">
            <div>
              <p className="eyebrow">ReLoop-owned stock</p>
              <h2 id="exchange-parts-title">Choose your replacement part</h2>
            </div>
          </div>

          <FilterBar
            activeFilters={activeFilters}
            onRemoveFilter={removeFilter}
            onClearAll={clearFilters}
            resultCount={filtered.length}
            resultNoun="part"
          >
            <div className="filter-bar__row">
              <label className="filter-bar__group">
                <span className="filter-bar__label">Category</span>
                <select
                  className="mp-select"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as PartCategory | '')}
                >
                  <option value="">All categories</option>
                  {PART_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="filter-bar__group">
                <span className="filter-bar__label">Brand</span>
                <select
                  className="mp-select"
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                >
                  <option value="">All brands</option>
                  {brands.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </FilterBar>

          {loading ? <SkeletonCards count={6} label="Loading exchange parts" /> : null}

          {!loading && error ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>We could not load the exchange parts right now. Check your connection and try again.</p>
                <button type="button" className="inline-alert__action" onClick={retryParts}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {!loading && !error && filtered.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title={parts.length === 0 ? 'No exchange parts are listed yet' : 'No exchange parts match those filters'}
              description={
                parts.length === 0
                  ? 'New stock is added regularly. You can also browse the used-parts marketplace.'
                  : 'Try a different category or brand, or clear the filters to see everything.'
              }
              action={
                parts.length === 0 ? (
                  <Link to="/market" className="btn btn--primary">
                    Visit the used-parts market
                  </Link>
                ) : (
                  <button type="button" className="btn btn--outline" onClick={clearFilters}>
                    Clear filters
                  </button>
                )
              }
            />
          ) : null}

          {!loading && !error && filtered.length > 0 ? (
            <>
              <div className="mp-grid mp-grid--wide">
                {filtered.map((part) => (
                  <PartCard key={part.id || part.slug} part={part} />
                ))}
              </div>
              <p className="mp-price-note">
                Exchange prices are illustrative planning figures, like the repair price list, and
                are confirmed at exchange. Parts without a real photo show an honest placeholder.
              </p>
            </>
          ) : null}
        </div>
      </section>
    </>
  );
}

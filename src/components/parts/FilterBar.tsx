import { useId, useState, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

export interface ActiveFilter {
  key: string;
  label: string;
}

interface FilterBarProps {
  activeFilters: ActiveFilter[];
  onRemoveFilter: (key: string) => void;
  onClearAll: () => void;
  resultCount: number;
  resultNoun: string;
  loading?: boolean;
  children?: ReactNode;
}

export function FilterBar({
  activeFilters,
  onRemoveFilter,
  onClearAll,
  resultCount,
  resultNoun,
  loading = false,
  children,
}: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const hasControls = Boolean(children);
  const countLabel = loading
    ? 'Loading results…'
    : `${resultCount} ${resultNoun}${resultCount === 1 ? '' : 's'} found`;

  return (
    <section className="filter-bar" aria-label="Filter results">
      {hasControls ? (
        <div className="filter-bar__head">
          <button
            type="button"
            className="filter-bar__toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((previous) => !previous)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            Filters
          </button>
        </div>
      ) : null}

      {hasControls ? (
        <div
          id={panelId}
          className={`filter-bar__panel${open ? ' is-open' : ''}`}
          hidden={!open}
        >
          {children}
        </div>
      ) : null}

      {activeFilters.length > 0 ? (
        <ul className="filter-bar__chips" aria-label="Active filters">
          {activeFilters.map((filter) => (
            <li key={filter.key} className="filter-bar__chip">
              <span>{filter.label}</span>
              <button
                type="button"
                className="filter-bar__chip-remove"
                aria-label={`Remove filter: ${filter.label}`}
                onClick={() => onRemoveFilter(filter.key)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="filter-bar__footer">
        <p className="filter-bar__count" aria-live="polite">
          {countLabel}
        </p>
        {activeFilters.length > 0 ? (
          <button
            type="button"
            className="filter-bar__clear"
            onClick={onClearAll}
          >
            {hasControls ? 'Clear all' : 'Clear filters'}
          </button>
        ) : null}
      </div>
    </section>
  );
}

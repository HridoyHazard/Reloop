import { Info, RefreshCw } from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import type { Catalog } from '../types';
import { useStats } from '../lib/useStats';

const catalog = rawCatalog as Catalog;

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(value);
}

interface ImpactTrackerProps {
  variant?: 'compact' | 'full';
}

export function ImpactTracker({ variant = 'compact' }: ImpactTrackerProps) {
  const { data, loading, error, refresh } = useStats();
  const assumptions = catalog.impactAssumptions;
  const target = {
    ewasteKg: catalog.plannedRepairs * assumptions.ewasteKgPerRepair,
    co2eKg: catalog.plannedRepairs * assumptions.co2eKgPerRepair,
  };

  if (loading) {
    return (
      <div className={`tracker tracker--${variant} tracker--loading`} aria-busy="true" aria-live="polite">
        <p className="tracker__eyebrow">Live booking counter</p>
        <p className="tracker__loading-text">Loading the latest booking impact…</p>
        <div className="tracker__skeleton tracker__skeleton--bar" aria-hidden="true" />
        <div className="tracker__metrics" aria-hidden="true">
          <div className="tracker__skeleton tracker__skeleton--tile" />
          <div className="tracker__skeleton tracker__skeleton--tile" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`tracker tracker--${variant} tracker--error`} role="status">
        <p className="tracker__eyebrow">Live booking counter</p>
        <p className="tracker__error-text">
          The live counter is unavailable right now. Our Year 1 planning target is still{' '}
          <strong>{catalog.plannedRepairs} repairs</strong>.
        </p>
        <div className="tracker__metrics">
          <div>
            <span>Year 1 target e-waste avoided</span>
            <strong>{formatNumber(target.ewasteKg)} kg</strong>
          </div>
          <div>
            <span>Year 1 target CO₂e avoided</span>
            <strong>{formatNumber(target.co2eKg)} kg</strong>
          </div>
        </div>
        <button type="button" className="btn btn--ghost-light btn--sm" onClick={() => void refresh()}>
          <RefreshCw size={16} aria-hidden="true" />
          Try the counter again
        </button>
      </div>
    );
  }

  const { activeBookings, plannedRepairs, progressPercent, impact } = data;
  const remaining = Math.max(plannedRepairs - activeBookings, 0);
  const barWidth = activeBookings > 0 ? Math.max(progressPercent, 2) : 0;

  return (
    <div className={`tracker tracker--${variant}`} aria-live="polite">
      <div className="tracker__top">
        <div>
          <p className="tracker__eyebrow">Repairs booked so far</p>
          <p className="tracker__count">
            <strong>{formatNumber(activeBookings)}</strong>
            <span>of {plannedRepairs} Year 1 target</span>
          </p>
        </div>
        <span className="tracker__badge">{formatNumber(progressPercent)}% of goal</span>
      </div>

      <div
        className="tracker__bar"
        role="progressbar"
        aria-label="Progress towards the Year 1 repair target"
        aria-valuemin={0}
        aria-valuemax={plannedRepairs}
        aria-valuenow={activeBookings}
        aria-valuetext={`${activeBookings} of ${plannedRepairs} planned Year 1 repairs booked`}
      >
        <span style={{ width: `${barWidth}%` }} />
      </div>
      <div className="tracker__meta">
        <span>{activeBookings > 0 ? 'The loop is moving.' : 'Be the first booking in the loop.'}</span>
        <span>{formatNumber(remaining)} repairs to go</span>
      </div>

      <div className="tracker__metrics">
        <div>
          <span>Projected e-waste avoided</span>
          <strong>{formatNumber(impact.logged.ewasteKg)} kg</strong>
          <small>Year 1 target: {formatNumber(impact.yearOneTarget.ewasteKg)} kg</small>
        </div>
        <div>
          <span>Projected CO₂e avoided</span>
          <strong>{formatNumber(impact.logged.co2eKg)} kg</strong>
          <small>Year 1 target: {formatNumber(impact.yearOneTarget.co2eKg)} kg</small>
        </div>
      </div>

      <p className="tracker__note">
        <Info size={16} aria-hidden="true" />
        <span>
          Projected from active bookings using {assumptions.ewasteKgPerRepair} kg e-waste and {assumptions.co2eKgPerRepair} kg
          CO₂e per repair. {assumptions.note}
        </span>
      </p>
    </div>
  );
}

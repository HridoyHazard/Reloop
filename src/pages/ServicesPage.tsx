import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, GraduationCap, Recycle, ShieldCheck, Wrench } from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import type { Catalog, Category } from '../types';
import { usePageTitle } from '../lib/usePageTitle';
import { RepairCard } from '../components/RepairCard';
import { PageCta } from '../components/PageCta';

const catalog = rawCatalog as Catalog;

type Filter = 'all' | Category;

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All repairs' },
  { value: 'phone', label: 'Phones' },
  { value: 'laptop', label: 'Laptops' },
];

export function ServicesPage() {
  usePageTitle('Repairs & prices — ReLoop Tech');
  const [filter, setFilter] = useState<Filter>('all');
  const [student, setStudent] = useState(true);

  const repairs = useMemo(
    () => catalog.repairs.filter((repair) => filter === 'all' || repair.category === filter),
    [filter],
  );

  return (
    <>
      <section className="page-hero page-hero--cream">
        <div className="container page-hero__grid">
          <div className="page-hero__copy">
            <p className="eyebrow">Repairs &amp; prices</p>
            <h1>Clear prices. No small-print surprises.</h1>
            <p className="page-hero__lede">
              Common phone and laptop repairs, priced from the start. We confirm the exact quote after a quick
              assessment — before any work begins.
            </p>
            <div className="page-hero__facts" aria-label="Price promises">
              <span>
                <ShieldCheck size={17} aria-hidden="true" />
                6-month warranty
              </span>
              <span>
                <GraduationCap size={17} aria-hidden="true" />
                15% student discount
              </span>
              <span>
                <Recycle size={17} aria-hidden="true" />
                Old parts recycled
              </span>
            </div>
          </div>
          <div className="page-hero__art" aria-hidden="true">
            <span className="page-hero__art-ring" />
            <img src="/brand/reloop-mark.webp" alt="" width="236" height="219" decoding="async" />
            <span className="page-hero__art-note">
              <Wrench size={18} />
              Fix first
            </span>
          </div>
        </div>
      </section>

      <section className="section section--paper section--flush-top">
        <div className="container">
          <div className="services-filter">
            <div className="services-filter__group" role="group" aria-label="Filter repairs by device">
              {FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`filter-chip${filter === option.value ? ' is-active' : ''}`}
                  aria-pressed={filter === option.value}
                  onClick={() => setFilter(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <label className="switch" htmlFor="student-prices">
              <input
                id="student-prices"
                type="checkbox"
                checked={student}
                onChange={(event) => setStudent(event.target.checked)}
              />
              <span className="switch__track" aria-hidden="true">
                <span className="switch__thumb" />
              </span>
              <span className="switch__label">Show student prices</span>
            </label>

            <p className="services-filter__count" aria-live="polite">
              {repairs.length} {repairs.length === 1 ? 'repair' : 'repairs'} shown
            </p>
          </div>

          <div className="repair-grid">
            {repairs.map((repair) => (
              <RepairCard key={repair.id} repair={repair} student={student} />
            ))}
          </div>

          <p className="price-note">
            <span aria-hidden="true">*</span> Prices are from-prices for common models. Parts for some devices may
            cost more; we will always confirm the exact quote before starting work.
          </p>
        </div>
      </section>

      <section className="section section--cream">
        <div className="container">
          <div className="section-head section-head--center">
            <div>
              <p className="eyebrow">The price is the promise</p>
              <h2>What every repair includes.</h2>
            </div>
          </div>
          <div className="feature-grid feature-grid--three">
            <article className="feature-card">
              <span className="feature-card__icon">
                <Wrench size={22} aria-hidden="true" />
              </span>
              <h3>A quote before work</h3>
              <p>
                We check the device, explain the fault and confirm the exact price. You approve it before we pick up
                a screwdriver.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-card__icon">
                <ShieldCheck size={22} aria-hidden="true" />
              </span>
              <h3>Six months of cover</h3>
              <p>
                Planned warranty on the replacement parts and our workmanship. If a covered fault returns, bring it
                back and we will put it right.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-card__icon">
                <Recycle size={22} aria-hidden="true" />
              </span>
              <h3>A proper exit for old parts</h3>
              <p>
                Screens, batteries and components are sent to a WEEE-authorised recycler. Nothing useful goes in the
                bin.
              </p>
            </article>
          </div>
          <div className="center-action">
            <Link to="/book" className="btn btn--primary btn--lg">
              Book your repair
              <ArrowRight size={19} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <PageCta
        title="Not sure which repair you need?"
        text="Book a diagnostic and we will find the fault, explain your options and quote before any work starts."
        primary={{ label: 'Book a diagnostic', to: '/book?repair=phone-diagnostic' }}
        secondary={{ label: 'Ask a question', to: '/help' }}
      />
    </>
  );
}

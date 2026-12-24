import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, GraduationCap, Smartphone, Laptop } from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import { calculateQuote, formatGBP } from '../../shared/pricing.js';
import type { Catalog, Category } from '../types';
import { RepairIcon } from './RepairIcon';
import { RepairOrReplaceAdvice } from './RepairOrReplaceAdvice';

const catalog = rawCatalog as Catalog;

function defaultRepairId(category: Category): string {
  const firstPopular = catalog.repairs.find((repair) => repair.category === category && repair.popular);
  const first = firstPopular ?? catalog.repairs.find((repair) => repair.category === category);
  return first?.id ?? '';
}

export function EstimateCard() {
  const [category, setCategory] = useState<Category>('phone');
  const [repairId, setRepairId] = useState(() => defaultRepairId('phone'));
  const [isStudent, setIsStudent] = useState(true);
  const selectId = useId();
  const studentId = useId();

  const options = catalog.repairs.filter((repair) => repair.category === category);
  const repair = options.find((option) => option.id === repairId) ?? options[0];
  const quote = calculateQuote(catalog, repair.id, isStudent);
  const bookHref = `/book?repair=${encodeURIComponent(repair.id)}&student=${isStudent ? '1' : '0'}`;

  function handleCategory(next: Category) {
    setCategory(next);
    setRepairId(defaultRepairId(next));
  }

  return (
    <aside className="estimate" aria-label="Repair price estimator">
      <div className="estimate__header">
        <div>
          <p className="estimate__kicker">Repair ticket</p>
          <h2 className="estimate__title">What needs fixing?</h2>
        </div>
        <span className="estimate__stamp" aria-hidden="true">
          No. 001
        </span>
      </div>

      <div className="segmented" role="group" aria-label="Device type">
        <button
          type="button"
          className={`segmented__btn${category === 'phone' ? ' is-active' : ''}`}
          aria-pressed={category === 'phone'}
          onClick={() => handleCategory('phone')}
        >
          <Smartphone size={18} aria-hidden="true" />
          Phone
        </button>
        <button
          type="button"
          className={`segmented__btn${category === 'laptop' ? ' is-active' : ''}`}
          aria-pressed={category === 'laptop'}
          onClick={() => handleCategory('laptop')}
        >
          <Laptop size={18} aria-hidden="true" />
          Laptop
        </button>
      </div>

      <div className="estimate__field">
        <label htmlFor={selectId} className="field__label">
          Repair type
        </label>
        <div className="select-wrap">
          <span className="select-wrap__icon" aria-hidden="true">
            <RepairIcon repairId={repair.id} size={18} />
          </span>
          <select
            id={selectId}
            className="select select--with-icon"
            value={repair.id}
            onChange={(event) => setRepairId(event.target.value)}
          >
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          <ChevronDown className="select-wrap__chevron" size={18} aria-hidden="true" />
        </div>
        <p className="estimate__repair-meta">
          {repair.duration} <span aria-hidden="true">·</span> {repair.includes[0]}
        </p>
      </div>

      <label className="student-toggle" htmlFor={studentId}>
        <input
          id={studentId}
          type="checkbox"
          checked={isStudent}
          onChange={(event) => setIsStudent(event.target.checked)}
        />
        <span className="student-toggle__box" aria-hidden="true">
          <GraduationCap size={15} />
        </span>
        <span className="student-toggle__text">
          <strong>I&apos;m a student</strong>
          <small>Apply {catalog.discountPercent}% student discount</small>
        </span>
      </label>

      <div className="estimate__perforation" aria-hidden="true">
        <span className="estimate__notch estimate__notch--left" />
        <span className="estimate__dash" />
        <span className="estimate__notch estimate__notch--right" />
      </div>

      <div className="estimate__total" aria-live="polite" aria-atomic="true" data-testid="estimate-price">
        <div className="estimate__total-copy">
          <span className="estimate__total-label">{isStudent ? 'Your student price' : 'Estimated price'}</span>
          {isStudent && quote ? (
            <span className="estimate__saving">
              You save {formatGBP(quote.discountPence)} — was {formatGBP(quote.basePence)}
            </span>
          ) : (
            <span className="estimate__saving">Student discount off. Tick above to apply it.</span>
          )}
        </div>
        <strong className="estimate__price">{formatGBP(quote?.totalPence ?? 0)}</strong>
      </div>

      <Link to={bookHref} className="btn btn--primary btn--block estimate__cta">
        Book this repair
        <ArrowRight size={18} aria-hidden="true" />
      </Link>

      <RepairOrReplaceAdvice repairId={repair.id} isStudent={isStudent} variant="estimate" />

      <p className="estimate__fineprint">
        From-price. We confirm the exact quote after a quick assessment, before any work starts.
      </p>
    </aside>
  );
}

import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, Clock } from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import { calculateQuote, formatGBP } from '../../shared/pricing.js';
import type { Catalog, Repair } from '../types';
import { RepairIcon } from './RepairIcon';

const catalog = rawCatalog as Catalog;

interface RepairCardProps {
  repair: Repair;
  student: boolean;
  detailed?: boolean;
}

export function RepairCard({ repair, student, detailed = true }: RepairCardProps) {
  const quote = calculateQuote(catalog, repair.id, student);
  const standardPence = Math.round(repair.price * 100);
  const categoryLabel = repair.category === 'phone' ? 'Phone' : 'Laptop';
  const bookHref = `/book?repair=${encodeURIComponent(repair.id)}&student=${student ? '1' : '0'}`;

  return (
    <article className={`repair-card${repair.popular ? ' repair-card--popular' : ''}`}>
      <div className="repair-card__top">
        <span className="repair-card__icon">
          <RepairIcon repairId={repair.id} size={24} />
        </span>
        <span className="pill pill--soft">{categoryLabel}</span>
      </div>

      <h3 className="repair-card__title">{repair.name}</h3>
      <p className="repair-card__tagline">{repair.tagline}</p>

      {detailed ? (
        <ul className="repair-card__includes">
          {repair.includes.map((item) => (
            <li key={item}>
              <Check size={15} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="repair-card__footer">
        <div className="repair-card__price">
          <span className="repair-card__price-label">{student ? 'Student price' : 'From'}</span>
          <span className="repair-card__price-row">
            {student ? <s aria-label="Standard price">{formatGBP(standardPence)}</s> : null}
            <strong>{formatGBP(quote?.totalPence ?? standardPence)}</strong>
          </span>
          <span className="repair-card__duration">
            <Clock size={14} aria-hidden="true" />
            {repair.duration}
          </span>
        </div>
        <Link
          to={bookHref}
          className="btn btn--dark btn--sm"
          aria-label={`Book ${categoryLabel.toLowerCase()} ${repair.name.toLowerCase()}`}
        >
          Book
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

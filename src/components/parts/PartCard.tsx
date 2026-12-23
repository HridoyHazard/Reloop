import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageOff } from 'lucide-react';
import { formatMoney } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import { partCategoryLabel } from '../../lib/exchange';
import type { Part } from '../../types';
import { ConditionBadge } from './ConditionBadge';

interface PartCardProps {
  part: Part;
  headingLevel?: 'h2' | 'h3';
}

/**
 * Card for ReLoop-owned exchange stock. Real photos are shown when they exist;
 * otherwise the honest placeholder is used — stock or invented images never are.
 */
export function PartCard({ part, headingLevel = 'h3' }: PartCardProps) {
  const [broken, setBroken] = useState(false);
  const href = `/exchange/parts/${encodeURIComponent(part.slug)}`;
  const firstImageId = part.imageIds?.[0];
  const Heading = headingLevel;

  return (
    <article className="mp-card">
      <Link to={href} className="mp-card__media" tabIndex={-1} aria-hidden="true">
        {firstImageId && !broken ? (
          <img
            src={imageUrl(firstImageId)}
            alt=""
            loading="lazy"
            onError={() => setBroken(true)}
          />
        ) : (
          <div className="mp-photo-placeholder">
            <ImageOff size={26} aria-hidden="true" />
            <span>No real product photo available.</span>
          </div>
        )}
        <span className="mp-card__badge">
          <ConditionBadge condition={part.condition} />
        </span>
      </Link>

      <div className="mp-card__body">
        <p className="mp-card__kicker">
          <span>{part.brand}</span>
          <span aria-hidden="true">·</span>
          <span>{partCategoryLabel(part.category)}</span>
        </p>
        <Heading className="mp-card__title">
          <Link to={href}>{part.title}</Link>
        </Heading>
        <p className="mp-card__meta">{part.model}</p>
        <div className="mp-card__footer">
          <span className="mp-price mp-price--sm">
            {formatMoney(part.pricePence)}
            <span className="mp-price-note">Before trade-in credit</span>
          </span>
          <span className="mp-badge mp-badge--neutral">
            {part.stock > 0 ? `${part.stock} in stock` : 'Out of stock'}
          </span>
        </div>
      </div>
    </article>
  );
}

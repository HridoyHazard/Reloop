import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageOff } from 'lucide-react';
import { formatMoney } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import type { Listing } from '../../types';
import { ConditionBadge } from './ConditionBadge';

interface ListingCardProps {
  listing: Listing;
  headingLevel?: 'h2' | 'h3';
}

export function ListingCard({ listing, headingLevel = 'h3' }: ListingCardProps) {
  const [broken, setBroken] = useState(false);
  const href = `/market/${encodeURIComponent(listing.id)}`;
  const firstImageId = listing.imageIds[0];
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
          <ConditionBadge condition={listing.condition} />
        </span>
      </Link>

      <div className="mp-card__body">
        <p className="mp-card__kicker">
          <span>{listing.brand}</span>
          <span aria-hidden="true">·</span>
          <span>{listing.category}</span>
        </p>
        <Heading className="mp-card__title">
          <Link to={href}>{listing.title}</Link>
        </Heading>
        <p className="mp-card__meta">
          {listing.model}
          {listing.seller?.displayName ? ` · Sold by ${listing.seller.displayName}` : ''}
        </p>
        <div className="mp-card__footer">
          <span className="mp-price mp-price--sm">{formatMoney(listing.pricePence)}</span>
          {listing.status !== 'active' ? (
            <span className="mp-badge mp-badge--neutral">{listing.status}</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

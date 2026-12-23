interface SkeletonCardsProps {
  count?: number;
  label?: string;
}

export function SkeletonCards({ count = 6, label = 'Loading results' }: SkeletonCardsProps) {
  return (
    <div role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      <div className="mp-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="mp-skeleton-card">
            <div className="mp-skeleton mp-skeleton-card__media" />
            <div className="mp-skeleton mp-skeleton-card__line mp-skeleton-card__line--short" />
            <div className="mp-skeleton mp-skeleton-card__line" />
            <div className="mp-skeleton mp-skeleton-card__line" />
          </div>
        ))}
      </div>
    </div>
  );
}

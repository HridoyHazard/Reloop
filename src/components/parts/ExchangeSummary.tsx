import { useId } from 'react';
import { formatMoney } from '../../lib/money';
import type { ExchangePricing } from '../../types';

interface ExchangeSummaryProps {
  pricing: ExchangePricing;
  title?: string;
  note?: string;
}

export function ExchangeSummary({
  pricing,
  title = 'Price breakdown',
  note,
}: ExchangeSummaryProps) {
  const headingId = useId();
  const hasUnusedCredit = pricing.unusedCreditPence > 0;

  return (
    <section className="exchange-summary-card mp-panel" aria-labelledby={headingId}>
      <h2 id={headingId} className="exchange-summary-card__title">
        {title}
      </h2>

      <dl className="exchange-summary">
        <div className="exchange-summary__row">
          <dt>Part price</dt>
          <dd>{formatMoney(pricing.partPricePence)}</dd>
        </div>
        <div className="exchange-summary__row exchange-summary__row--credit">
          <dt>Old-part credit</dt>
          <dd>−{formatMoney(pricing.appliedCreditPence)}</dd>
        </div>
        <div className="exchange-summary__row">
          <dt>Service fee</dt>
          <dd>{formatMoney(pricing.serviceFeePence)}</dd>
        </div>
        <div className="exchange-summary__row">
          <dt>Postage</dt>
          <dd>{formatMoney(pricing.postagePence)}</dd>
        </div>
        <div className="exchange-summary__row exchange-summary__row--total">
          <dt>Total to pay</dt>
          <dd>{formatMoney(pricing.payablePence)}</dd>
        </div>
      </dl>

      {hasUnusedCredit ? (
        <p className="exchange-summary__note">
          Old-part value {formatMoney(pricing.tradeInValuePence)} is capped at the part price:{' '}
          {formatMoney(pricing.appliedCreditPence)} is applied and{' '}
          {formatMoney(pricing.unusedCreditPence)} cannot be paid out in cash.
        </p>
      ) : null}

      {note ? <p className="exchange-summary__note">{note}</p> : null}
    </section>
  );
}

import { useId, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { formatMoney } from '../lib/money';
import { getRepairOrReplaceAdvice } from '../lib/repair-replace';

interface RepairOrReplaceAdviceProps {
  repairId: string;
  isStudent: boolean;
  device?: { brand?: string; model?: string };
  variant?: 'estimate' | 'review' | 'summary';
}

/**
 * "Repair or replace?" suggestion shown once a repair quote is expensive.
 * Renders nothing for cheap repairs, so callers can include it unconditionally.
 */
export function RepairOrReplaceAdvice({
  repairId,
  isStudent,
  device,
  variant = 'estimate',
}: RepairOrReplaceAdviceProps) {
  const titleId = useId();
  const brand = device?.brand ?? '';
  const model = device?.model ?? '';
  const advice = useMemo(
    () => getRepairOrReplaceAdvice({ repairId, isStudent, device: { brand, model } }),
    [repairId, isStudent, brand, model],
  );

  if (!advice) return null;

  const part = advice.part;
  const heading = (
    <div className="repair-replace__head">
      <span className="repair-replace__icon" aria-hidden="true">
        <RefreshCw size={15} />
      </span>
      <h3 id={titleId} className="repair-replace__title">
        Repair or replace?
      </h3>
    </div>
  );

  if (variant === 'summary') {
    return (
      <section
        className="repair-replace repair-replace--summary"
        aria-labelledby={titleId}
        data-testid="repair-or-replace-summary"
      >
        {heading}
        {part ? (
          <p className="repair-replace__lead">
            Exchange from <strong>{formatMoney(part.pricePence)}</strong> with an indicative{' '}
            <strong>{formatMoney(advice.appliedCreditPence)}</strong> credit for your old part —
            estimated <strong>{formatMoney(advice.netPence ?? part.pricePence)}</strong> after
            credit.
          </p>
        ) : (
          <p className="repair-replace__lead">
            Trade in your old part for an indicative{' '}
            <strong>{formatMoney(advice.creditPence)}</strong> credit toward an upgrade.
          </p>
        )}
        <div className="repair-replace__actions">
          <Link to={advice.exchangeHref} className="repair-replace__summary-link">
            {part ? 'Trade in and upgrade' : 'Start a trade-in'}
          </Link>
          <Link to={advice.partHref} className="repair-replace__summary-link">
            {part ? 'See this exchange part' : 'Browse exchange parts'}
          </Link>
        </div>
      </section>
    );
  }

  const compact = variant === 'estimate';
  const actions = part ? (
    <>
      <Link to={advice.partHref} className="btn btn--dark btn--sm">
        See this exchange part
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
      <Link to={advice.exchangeHref} className="btn btn--outline btn--sm">
        Trade in your old part
      </Link>
      {compact ? null : (
        <Link to={advice.marketHref} className="btn btn--ghost btn--sm">
          Browse used parts
        </Link>
      )}
    </>
  ) : (
    <>
      <Link to={advice.browseHref} className="btn btn--dark btn--sm">
        Browse exchange parts
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
      <Link to={advice.exchangeHref} className="btn btn--outline btn--sm">
        Start a trade-in
      </Link>
      {compact ? null : (
        <Link to={advice.marketHref} className="btn btn--ghost btn--sm">
          Browse used parts
        </Link>
      )}
    </>
  );

  return (
    <section
      className={`repair-replace repair-replace--${variant}`}
      aria-labelledby={titleId}
      data-testid="repair-or-replace"
    >
      {heading}

      {part ? (
        <>
          <p className="repair-replace__lead">
            <strong>
              {advice.repairName} {formatMoney(advice.repairPricePence)}
            </strong>{' '}
            — or buy the tested <strong>{part.title}</strong> from{' '}
            <strong>{formatMoney(part.pricePence)}</strong> and trade in your old one for an
            indicative <strong>{formatMoney(advice.appliedCreditPence)}</strong> credit.
          </p>

          {compact ? (
            <p className="repair-replace__net">
              Estimated after credit:{' '}
              <strong>{formatMoney(advice.netPence ?? part.pricePence)}</strong> +{' '}
              {formatMoney(advice.postagePence)} tracked postage.
            </p>
          ) : (
            <dl className="repair-replace__figures">
              <div>
                <dt>Repair today</dt>
                <dd>{formatMoney(advice.repairPricePence)}</dd>
              </div>
              <div>
                <dt>Tested exchange part</dt>
                <dd>{formatMoney(part.pricePence)}</dd>
              </div>
              <div>
                <dt>Indicative old-part credit</dt>
                <dd>−{formatMoney(advice.appliedCreditPence)}</dd>
              </div>
              <div className="repair-replace__total">
                <dt>Estimated after credit</dt>
                <dd>
                  {formatMoney(advice.netPence ?? part.pricePence)}{' '}
                  <small>+ {formatMoney(advice.postagePence)} tracked postage</small>
                </dd>
              </div>
            </dl>
          )}
        </>
      ) : (
        <p className="repair-replace__lead">
          <strong>
            {advice.repairName} {formatMoney(advice.repairPricePence)}
          </strong>{' '}
          — or trade in your old one for an indicative{' '}
          <strong>{formatMoney(advice.creditPence)}</strong> credit toward an upgrade.
        </p>
      )}

      <div className="repair-replace__actions">{actions}</div>

      <p className="repair-replace__fineprint">
        Indicative credit only, confirmed after inspection. Exchange prices are illustrative, like
        our repair price list.
      </p>
    </section>
  );
}

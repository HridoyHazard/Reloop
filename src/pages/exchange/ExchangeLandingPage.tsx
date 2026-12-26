import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Check,
  CircleAlert,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { EXCHANGE_POSTAGE_PENCE } from '../../../shared/parts-pricing.js';
import type { Part, PartCategory, PartCondition } from '../../types';
import { listParts } from '../../lib/api-exchange';
import { buildExchangePricing, estimateOldPart } from '../../lib/exchange';
import { formatMoney } from '../../lib/money';
import { usePageTitle } from '../../lib/usePageTitle';
import { PageCta } from '../../components/PageCta';
import { PartCard } from '../../components/parts/PartCard';
import { SkeletonCards } from '../../components/parts/SkeletonCards';
import { EmptyState } from '../../components/parts/EmptyState';

const EXAMPLE_PART_SLUG = 'iphone-13-oled-display';
const EXAMPLE_PART_PRICE_PENCE = 12900;
const EXAMPLE_OLD_PART: {
  category: PartCategory;
  condition: PartCondition;
  ageMonths: number;
  brand: string;
} = {
  category: 'phone',
  condition: 'good',
  ageMonths: 24,
  brand: 'Apple',
};

const STEPS = [
  {
    title: 'Tell us about your old part',
    text: 'Choose the ReLoop part you want, then describe the part you are trading in — brand, model, condition, age and any faults.',
  },
  {
    title: 'Add real photos',
    text: 'Upload 1 to 8 photos of your actual old part. They stay private to you and the ReLoop assessor.',
  },
  {
    title: 'Get an indicative value',
    text: 'See an indicative trade-in credit straight away. The confirmed value is set after an assessor checks your photos.',
  },
  {
    title: 'Pay only the difference',
    text: `Drop the old part at the studio or send it by tracked postage for ${formatMoney(EXCHANGE_POSTAGE_PENCE)}. Once approved, pay the difference.`,
  },
];

export function ExchangeLandingPage() {
  usePageTitle('Parts Exchange — trade in and pay the difference — ReLoop Tech');
  const [parts, setParts] = useState<Part[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listParts()
      .then((list) => {
        if (active) {
          setParts(list);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function retryParts() {
    setLoading(true);
    setError(false);
    setAttempt((value) => value + 1);
  }

  const exampleEstimate = estimateOldPart({
    ...EXAMPLE_OLD_PART,
    partPricePence: EXAMPLE_PART_PRICE_PENCE,
  });
  const examplePricing = buildExchangePricing({
    partPricePence: EXAMPLE_PART_PRICE_PENCE,
    tradeInValuePence: exampleEstimate?.estimatePence ?? 0,
    fulfilment: 'collection',
  });
  const featuredParts = parts.filter((part) => part.featured).slice(0, 3);
  const shownParts = featuredParts.length > 0 ? featuredParts : parts.slice(0, 3);

  return (
    <>
      <section className="mp-hero">
        <div className="container mp-hero__grid">
          <div className="mp-hero__copy">
            <p className="eyebrow">Parts Exchange</p>
            <h1>Trade in your old part. Pay only the difference.</h1>
            <p className="mp-hero__lede">
              Swap a broken or unused part for tested ReLoop stock. Tell us what you have, add real
              photos, and we will confirm your trade-in credit before you pay a penny.
            </p>
            <div className="mp-hero__actions">
              <Link to="/exchange/parts" className="btn btn--primary btn--lg">
                Browse exchange parts
                <ArrowRight size={19} aria-hidden="true" />
              </Link>
              <Link to="/exchange/new" className="btn btn--outline btn--lg">
                Start an exchange
              </Link>
            </div>
            <ul className="mp-hero__facts">
              <li>
                <ShieldCheck size={18} aria-hidden="true" />
                Tested ReLoop stock
              </li>
              <li>
                <Camera size={18} aria-hidden="true" />
                Real photos only
              </li>
              <li>
                <MapPin size={18} aria-hidden="true" />
                London studio collection
              </li>
            </ul>
          </div>

          <aside className="mp-hero__card" aria-labelledby="exchange-example-title">
            <p className="eyebrow eyebrow--lime">Worked example</p>
            <h2 id="exchange-example-title">iPhone 13 display swap</h2>
            <p>
              You want our iPhone 13 OLED display (£129). Your old iPhone 13 display is in Good
              condition and 2 years old, collected at the studio.
            </p>
            <dl className="booking-summary__list">
              <div>
                <dt>Part price</dt>
                <dd>{formatMoney(EXAMPLE_PART_PRICE_PENCE)}</dd>
              </div>
              <div>
                <dt>Old-part credit (Good, 24 months)</dt>
                <dd>−{formatMoney(exampleEstimate?.estimatePence ?? 0)}</dd>
              </div>
              <div>
                <dt>Service fee</dt>
                <dd>{formatMoney(examplePricing?.serviceFeePence ?? 0)}</dd>
              </div>
              <div>
                <dt>Collection postage</dt>
                <dd>{formatMoney(examplePricing?.postagePence ?? 0)}</dd>
              </div>
            </dl>
            <div className="booking-summary__total">
              <span>You pay</span>
              <strong>{formatMoney(examplePricing?.payablePence ?? 0)}</strong>
            </div>
            <p>
              Indicative figures only. The confirmed credit depends on the photos and inspection of
              your old part.
            </p>
            <Link
              to={`/exchange/new?part=${encodeURIComponent(EXAMPLE_PART_SLUG)}`}
              className="btn btn--primary"
            >
              Start this exchange
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="exchange-how-title">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">How the exchange works</p>
            <h2 id="exchange-how-title">Four clear steps, no obligation until you approve.</h2>
          </div>
          <ol className="mp-steps-list">
            {STEPS.map((step, index) => (
              <li key={step.title} className="mp-step-card">
                <span className="mp-step-card__num" aria-hidden="true">
                  {index + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="center-action">
            <Link to="/exchange/parts" className="btn btn--primary">
              Choose your replacement part
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="section section--cream" aria-labelledby="exchange-vs-market-title">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">Two ways to keep parts in use</p>
            <h2 id="exchange-vs-market-title">Exchange with ReLoop, or buy and sell with other students.</h2>
          </div>
          <div className="mp-grid mp-grid--wide">
            <article className="mp-panel">
              <h3>Parts Exchange</h3>
              <p className="muted">
                Trade your old part against ReLoop-owned, tested stock. We are the merchant, confirm
                the credit, and you pay the difference.
              </p>
              <ul className="mp-stack" aria-label="Exchange benefits">
                <li className="mp-row">
                  <Check size={17} aria-hidden="true" />
                  ReLoop stock, new or refurbished
                </li>
                <li className="mp-row">
                  <Check size={17} aria-hidden="true" />
                  Flat {formatMoney(EXCHANGE_POSTAGE_PENCE)} tracked postage, or free studio collection
                </li>
                <li className="mp-row">
                  <Check size={17} aria-hidden="true" />
                  Indicative value before you commit
                </li>
              </ul>
              <div className="mp-actions">
                <Link to="/exchange/parts" className="btn btn--primary">
                  Browse exchange parts
                </Link>
                <Link to="/exchange/new" className="btn btn--outline">
                  Start an exchange
                </Link>
              </div>
            </article>

            <article className="mp-panel mp-panel--cream">
              <h3>Buy &amp; sell used parts</h3>
              <p className="muted">
                The peer-to-peer marketplace for old or unused parts. Sellers set their own price and
                upload real photos; buyers compare condition, price and seller details.
              </p>
              <ul className="mp-stack" aria-label="Marketplace features">
                <li className="mp-row">
                  <Check size={17} aria-hidden="true" />
                  Filter by category, brand, model, condition and price
                </li>
                <li className="mp-row">
                  <Check size={17} aria-hidden="true" />
                  Multiple real photos with zoom and full defect disclosure
                </li>
                <li className="mp-row">
                  <Check size={17} aria-hidden="true" />
                  Seller pays out after you confirm receipt
                </li>
              </ul>
              <div className="mp-actions">
                <Link to="/market" className="btn btn--primary">
                  Visit the used-parts market
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="exchange-featured-title">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">Popular exchange parts</p>
            <h2 id="exchange-featured-title">Tested stock ready for a new device.</h2>
            <p>
              Exchange prices are shown before your trade-in credit. Parts without a real photo show
              an honest placeholder rather than a stock image.
            </p>
          </div>

          {loading ? <SkeletonCards count={3} label="Loading exchange parts" /> : null}

          {!loading && error ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>We could not load the exchange parts right now.</p>
                <button type="button" className="inline-alert__action" onClick={retryParts}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {!loading && !error && shownParts.length === 0 ? (
            <EmptyState
              icon={Truck}
              title="No exchange parts are listed yet"
              description="New stock is added regularly. In the meantime you can browse the used-parts marketplace."
              action={
                <Link to="/market" className="btn btn--primary">
                  Visit the used-parts market
                </Link>
              }
            />
          ) : null}

          {!loading && !error && shownParts.length > 0 ? (
            <div className="mp-grid mp-grid--wide">
              {shownParts.map((part) => (
                <PartCard key={part.id || part.slug} part={part} />
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <PageCta
        eyebrow="Ready to swap?"
        title="Give your old part a second life."
        text="Start an exchange with real photos of your old part, or sell it yourself on the used-parts market."
        primary={{ label: 'Start an exchange', to: '/exchange/new' }}
        secondary={{ label: 'Buy & sell used parts', to: '/market' }}
      />
    </>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  ChevronRight,
  CircleAlert,
  ImageOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { estimateSchema } from '../../../shared/parts-validation.js';
import type { Part, PartCondition, PartCategory, TradeInEstimate, FulfilmentMethod } from '../../types';
import { estimateTradeIn, getPart } from '../../lib/api-exchange';
import { ApiError } from '../../lib/api';
import {
  PART_CATEGORY_OPTIONS,
  PART_CONDITION_OPTIONS,
  buildExchangePricing,
  partCategoryLabel,
} from '../../lib/exchange';
import { formatMoney } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import { usePageTitle } from '../../lib/usePageTitle';
import { SelectField, TextField } from '../../components/Field';
import { ErrorSummary } from '../../components/ErrorSummary';
import { PhotoGallery } from '../../components/parts/PhotoGallery';
import { ConditionBadge } from '../../components/parts/ConditionBadge';
import { ExchangeSummary } from '../../components/parts/ExchangeSummary';
import { EmptyState } from '../../components/parts/EmptyState';

interface EstimateFormState {
  category: PartCategory;
  condition: PartCondition;
  ageMonths: string;
  brand: string;
}

function initialEstimateForm(part: Part): EstimateFormState {
  const category = PART_CATEGORY_OPTIONS.some((option) => option.value === part.category)
    ? part.category
    : 'phone';
  return {
    category,
    condition: 'good',
    ageMonths: '24',
    brand: part.brand,
  };
}

export function ExchangePartPage() {
  const { slug = '' } = useParams();
  const [part, setPart] = useState<Part | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [form, setForm] = useState<EstimateFormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [estimateError, setEstimateError] = useState<{ field: string; message: string } | null>(null);
  const [summarisedErrors, setSummarisedErrors] = useState<Array<{ field: string; message: string; targetId: string }>>([]);
  const [estimate, setEstimate] = useState<TradeInEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [fulfilment, setFulfilment] = useState<FulfilmentMethod>('collection');

  const loadPart = useCallback(async () => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setLoadError(false);
    try {
      const result = await getPart(slug);
      setPart(result);
      setForm(initialEstimateForm(result));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadPart();
  }, [loadPart]);

  usePageTitle(part ? `${part.title} — Parts Exchange — ReLoop Tech` : 'Exchange part — ReLoop Tech');

  function updateEstimateField<K extends keyof EstimateFormState>(key: K, value: EstimateFormState[K]) {
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous));
    setFieldErrors((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    clearSummarisedError(key);
    setEstimateError(null);
    setEstimate(null);
  }

  function clearSummarisedError(field: string) {
    setSummarisedErrors((previous) => previous.filter((error) => error.field !== field));
  }

  function targetIdForEstimateField(field: string): string {
    if (field === 'category') return 'field-estimateCategory';
    if (field === 'condition') return 'field-estimateCondition';
    if (field === 'ageMonths') return 'field-estimateAgeMonths';
    if (field === 'brand') return 'field-estimateBrand';
    return 'error-summary-title';
  }

  async function handleEstimate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!part || !form) return;

    const nextErrors: Record<string, string> = {};
    const ageTrimmed = form.ageMonths.trim();
    const ageIsWhole = /^\d+$/.test(ageTrimmed);
    if (!ageIsWhole) {
      nextErrors.ageMonths = 'Enter the age in whole months';
    }

    const parsed = estimateSchema.safeParse({
      category: form.category,
      condition: form.condition,
      ageMonths: ageIsWhole ? Number(ageTrimmed) : 0,
      brand: form.brand,
      partPricePence: part.pricePence,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues as Array<{ path: Array<string | number>; message: string }>) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setSummarisedErrors(
        Object.entries(nextErrors).map(([field, message]) => ({
          field,
          message,
          targetId: targetIdForEstimateField(field),
        })),
      );
      setEstimate(null);
      return;
    }

    setFieldErrors({});
    setSummarisedErrors([]);
    setEstimateError(null);
    setEstimating(true);
    try {
      const result = await estimateTradeIn({
        category: form.category,
        condition: form.condition,
        ageMonths: Number(ageTrimmed),
        brand: form.brand.trim(),
        partPricePence: part.pricePence,
      });
      setEstimate(result);
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        setFieldErrors((previous) => {
          const next = { ...previous };
          for (const detail of error.details) {
            const key = detail.field.split('.')[0];
            if (key) next[key] = detail.message;
          }
          return next;
        });
        setSummarisedErrors(
          error.details.map((detail) => {
            const key = detail.field.split('.')[0] ?? 'form';
            return {
              field: key,
              message: detail.message,
              targetId: targetIdForEstimateField(key),
            };
          }),
        );
      } else if (error instanceof ApiError) {
        setEstimateError({ field: 'form', message: error.message });
      } else {
        setEstimateError({
          field: 'form',
          message: 'We could not calculate an estimate right now. Check your connection and try again.',
        });
      }
    } finally {
      setEstimating(false);
    }
  }

  const pricing =
    part && estimate && form
      ? buildExchangePricing({
          partPricePence: part.pricePence,
          tradeInValuePence: estimate.estimatePence,
          fulfilment,
        })
      : null;

  if (loading) {
    return (
      <div className="container section section--tight" role="status" aria-live="polite">
        <p className="muted">Loading exchange part…</p>
      </div>
    );
  }

  if (notFound || (!loading && !part && !loadError)) {
    return (
      <section className="section section--paper">
        <div className="container">
          <EmptyState
            icon={ImageOff}
            title="We couldn't find that exchange part"
            description="It may have been removed from exchange stock, or the link may be wrong. Browse the current exchange parts instead."
            action={
              <Link to="/exchange/parts" className="btn btn--primary">
                Browse exchange parts
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  if (loadError || !part || !form) {
    return (
      <section className="section section--paper">
        <div className="container mp-stack">
          <div className="inline-alert inline-alert--error" role="alert">
            <CircleAlert size={20} aria-hidden="true" />
            <div>
              <p>We could not load this exchange part. Check your connection and try again.</p>
              <button type="button" className="inline-alert__action" onClick={() => void loadPart()}>
                <RefreshCw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
          <p>
            <Link to="/exchange/parts" className="btn btn--outline">
              Back to exchange parts
            </Link>
          </p>
        </div>
      </section>
    );
  }

  const images = (part.imageIds ?? []).map((id, index) => ({
    id,
    src: imageUrl(id),
    alt: `${part.title} photo ${index + 1}`,
  }));

  return (
    <>
      <section className="section section--paper mp-section-tight">
        <div className="container">
          <nav className="mp-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <ChevronRight size={15} aria-hidden="true" />
            <Link to="/exchange">Exchange</Link>
            <ChevronRight size={15} aria-hidden="true" />
            <Link to="/exchange/parts">Exchange parts</Link>
            <ChevronRight size={15} aria-hidden="true" />
            <span aria-current="page">{part.title}</span>
          </nav>

          <div className="listing-detail">
            <div className="listing-detail__info">
              <PhotoGallery images={images} title={part.title} />

              <div className="mp-stack">
                <p className="mp-card__kicker">
                  <span>{part.brand}</span>
                  <span aria-hidden="true">·</span>
                  <span>{part.model}</span>
                  <span aria-hidden="true">·</span>
                  <span>{partCategoryLabel(part.category)}</span>
                </p>
                <h1 className="listing-detail__title">{part.title}</h1>
                <div className="listing-detail__meta">
                  <ConditionBadge condition={part.condition} />
                  <span className={`mp-badge ${part.stock > 0 ? 'mp-badge--lime' : 'mp-badge--neutral'}`}>
                    {part.stock > 0 ? `${part.stock} in stock` : 'Out of stock'}
                  </span>
                </div>
                <p>{part.spec}</p>
                {images.length === 0 ? (
                  <div className="mp-notice mp-notice--info">
                    <ImageOff size={18} aria-hidden="true" />
                    <span>
                      We only show real photos of the actual part. Because no real photo exists for
                      this part yet, you see &ldquo;No real product photo available.&rdquo; instead
                      of a stock or AI-generated image.
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            <aside className="mp-aside" aria-label="Price and exchange estimate">
              <div className="mp-panel mp-stack">
                <div>
                  <p className="eyebrow">Exchange stock price</p>
                  <p className="mp-price">{formatMoney(part.pricePence)}</p>
                  <p className="mp-price-note">Before your old-part credit. Confirmed at exchange.</p>
                </div>
                <Link
                  to={`/exchange/new?part=${encodeURIComponent(part.slug)}`}
                  className="btn btn--primary btn--lg"
                >
                  Start exchange
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <p className="mp-price-note">
                  You will add real photos of your old part and see an indicative credit before
                  submitting.
                </p>
              </div>

              <div className="mp-panel mp-stack">
                <div>
                  <h2>Estimate your old-part credit</h2>
                  <p className="muted">
                    Tell us about the part you want to trade in. This is an indicative estimate
                    only — an assessor confirms the value from your photos.
                  </p>
                </div>

                <form className="mp-form" onSubmit={handleEstimate} noValidate>
                  <ErrorSummary errors={summarisedErrors} />
                  {estimateError ? (
                    <div className="inline-alert inline-alert--error" role="alert">
                      <CircleAlert size={18} aria-hidden="true" />
                      <div>
                        <p>{estimateError.message}</p>
                      </div>
                    </div>
                  ) : null}

                  <SelectField
                    id="field-estimateCategory"
                    label="Old part category"
                    value={form.category}
                    onChange={(event) => updateEstimateField('category', event.target.value as PartCategory)}
                    error={fieldErrors.category}
                    required
                  >
                    {PART_CATEGORY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </SelectField>

                  <TextField
                    id="field-estimateBrand"
                    label="Old part brand"
                    value={form.brand}
                    onChange={(event) => updateEstimateField('brand', event.target.value)}
                    error={fieldErrors.brand}
                    hint="For example Apple, Samsung or Google."
                    autoComplete="off"
                    maxLength={40}
                    required
                  />

                  <SelectField
                    id="field-estimateCondition"
                    label="Old part condition"
                    value={form.condition}
                    onChange={(event) => updateEstimateField('condition', event.target.value as PartCondition)}
                    error={fieldErrors.condition}
                    required
                  >
                    {PART_CONDITION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </SelectField>

                  <TextField
                    id="field-estimateAgeMonths"
                    label="Age of the old part (months)"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={240}
                    value={form.ageMonths}
                    onChange={(event) => updateEstimateField('ageMonths', event.target.value)}
                    error={fieldErrors.ageMonths}
                    hint="How old it is in whole months, for example 24."
                    required
                  />

                  <button type="submit" className="btn btn--outline" disabled={estimating}>
                    <Calculator size={17} aria-hidden="true" />
                    {estimating ? 'Calculating…' : 'Get indicative estimate'}
                  </button>
                </form>

                {estimate && pricing ? (
                  <div className="mp-stack" aria-live="polite">
                    <div className="mp-notice mp-notice--success">
                      <ShieldCheck size={18} aria-hidden="true" />
                      <span>
                        Indicative old-part credit <strong>{formatMoney(estimate.estimatePence)}</strong>
                        {estimate.capped
                          ? ' (capped at 60% of the part price)'
                          : ''}
                        .
                      </span>
                    </div>

                    <fieldset className="choice-fieldset">
                      <legend className="choice-fieldset__legend">Handover for this preview</legend>
                      <div className="segmented segmented--booking" role="group" aria-label="Handover method">
                        <button
                          type="button"
                          className={`segmented__btn${fulfilment === 'collection' ? ' is-active' : ''}`}
                          aria-pressed={fulfilment === 'collection'}
                          onClick={() => setFulfilment('collection')}
                        >
                          Collection
                        </button>
                        <button
                          type="button"
                          className={`segmented__btn${fulfilment === 'postage' ? ' is-active' : ''}`}
                          aria-pressed={fulfilment === 'postage'}
                          onClick={() => setFulfilment('postage')}
                        >
                          Tracked postage
                        </button>
                      </div>
                    </fieldset>

                    <ExchangeSummary
                      pricing={pricing}
                      title="Indicative exchange breakdown"
                      note="Indicative only. The final breakdown uses the value confirmed after assessment."
                    />

                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        const target = document.getElementById('field-estimateCategory');
                        target?.focus();
                      }}
                    >
                      Change estimate details
                    </button>
                  </div>
                ) : null}
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}

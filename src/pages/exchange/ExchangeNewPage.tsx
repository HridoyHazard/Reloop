import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  MapPin,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { tradeInSchema } from '../../../shared/parts-validation.js';
import { EXCHANGE_POSTAGE_PENCE } from '../../../shared/parts-pricing.js';
import type {
  FieldError,
  FulfilmentMethod,
  Part,
  PartCategory,
  PartCondition,
  TradeInEstimate,
} from '../../types';
import {
  createExchangeRequest,
  estimateTradeIn,
  listParts,
  type TradeInCreateInput,
} from '../../lib/api-exchange';
import { deleteImage, uploadImage } from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  PART_CATEGORY_OPTIONS,
  PART_CONDITION_OPTIONS,
  buildExchangePricing,
  estimateOldPart,
  formatAge,
  fulfilmentLabel,
  partCategoryLabel,
  partConditionLabel,
  toTradeInFieldErrors,
  tradeInStepForField,
} from '../../lib/exchange';
import { formatMoney } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import { usePageTitle } from '../../lib/usePageTitle';
import { SelectField, TextAreaField, TextField } from '../../components/Field';
import { ErrorSummary } from '../../components/ErrorSummary';
import { UploadField, type UploadItem } from '../../components/parts/UploadField';
import { ExchangeSummary } from '../../components/parts/ExchangeSummary';

const STEP_LABELS = ['Your part', 'Photos', 'Handover', 'Review'];
const STEP_TITLES = [
  'What are you trading in?',
  'Add real photos of your old part',
  'How should we collect it?',
  'Check everything over.',
];
const STEP_DESCRIPTIONS = [
  'Choose the ReLoop part you want, then tell us about the old part you are trading in.',
  'Upload 1 to 8 photos of your actual old part. They stay private to you and the ReLoop assessor.',
  'Choose collection or tracked postage, and confirm how we can reach you.',
  'Your request is ready. We will review your photos and confirm your trade-in value before you pay.',
];

interface ExchangeFormState {
  partSlug: string;
  oldPartCategory: PartCategory | '';
  oldPartBrand: string;
  oldPartModel: string;
  oldPartCondition: PartCondition | '';
  oldPartAgeMonths: string;
  oldPartSpecs: string;
  oldPartDefects: string;
  fulfilment: FulfilmentMethod;
  addressLine: string;
  postcode: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

const ERROR_FIELD_BY_KEY: Record<keyof ExchangeFormState, string> = {
  partSlug: 'partSlug',
  oldPartCategory: 'oldPart.category',
  oldPartBrand: 'oldPart.brand',
  oldPartModel: 'oldPart.model',
  oldPartCondition: 'oldPart.condition',
  oldPartAgeMonths: 'oldPart.ageMonths',
  oldPartSpecs: 'oldPart.specs',
  oldPartDefects: 'oldPart.defects',
  fulfilment: 'fulfilment',
  addressLine: 'addressLine',
  postcode: 'postcode',
  contactName: 'contact.name',
  contactEmail: 'contact.email',
  contactPhone: 'contact.phone',
};

function parseAgeMonths(value: string): number {
  const trimmed = value.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

export function ExchangeNewPage() {
  usePageTitle('Start an exchange — ReLoop Tech');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ExchangeFormState>(() => ({
    partSlug: searchParams.get('part') ?? '',
    oldPartCategory: '',
    oldPartBrand: '',
    oldPartModel: '',
    oldPartCondition: '',
    oldPartAgeMonths: '',
    oldPartSpecs: '',
    oldPartDefects: '',
    fulfilment: 'collection',
    addressLine: '',
    postcode: '',
    contactName: user?.displayName ?? '',
    contactEmail: user?.email ?? '',
    contactPhone: user?.phone ?? '',
  }));

  const [parts, setParts] = useState<Part[]>([]);
  const [partsLoading, setPartsLoading] = useState(true);
  const [partsError, setPartsError] = useState(false);

  const [photos, setPhotos] = useState<UploadItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [errors, setErrors] = useState<FieldError[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [serverEstimate, setServerEstimate] = useState<TradeInEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const hasMounted = useRef(false);

  const [partsAttempt, setPartsAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listParts()
      .then((list) => {
        if (!active) return;
        setParts(list);
        setPartsError(false);
        setForm((previous) => {
          if (!previous.partSlug) return previous;
          if (list.some((part) => part.slug === previous.partSlug)) return previous;
          return { ...previous, partSlug: '' };
        });
      })
      .catch(() => {
        if (active) setPartsError(true);
      })
      .finally(() => {
        if (active) setPartsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [partsAttempt]);

  function retryParts() {
    setPartsLoading(true);
    setPartsError(false);
    setPartsAttempt((value) => value + 1);
  }

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    if (errors.length === 0) {
      stepHeadingRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const selectedPart = parts.find((part) => part.slug === form.partSlug) ?? null;

  function errorFor(field: string): string | undefined {
    return errors.find((error) => error.field === field)?.message;
  }

  function updateField<K extends keyof ExchangeFormState>(key: K, value: ExchangeFormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    const errorField = ERROR_FIELD_BY_KEY[key];
    setErrors((previous) =>
      previous.filter((error) => {
        if (error.field === errorField) return false;
        if (
          key === 'fulfilment' &&
          value === 'collection' &&
          (error.field === 'addressLine' || error.field === 'postcode')
        ) {
          return false;
        }
        return true;
      }),
    );
    setSubmitError(null);
    if (
      key !== 'contactName' &&
      key !== 'contactEmail' &&
      key !== 'contactPhone' &&
      key !== 'addressLine' &&
      key !== 'postcode' &&
      key !== 'oldPartSpecs' &&
      key !== 'oldPartDefects'
    ) {
      setServerEstimate(null);
    }
  }

  function buildDraft() {
    return {
      partSlug: form.partSlug,
      oldPart: {
        category: form.oldPartCategory,
        brand: form.oldPartBrand,
        model: form.oldPartModel,
        condition: form.oldPartCondition,
        ageMonths: parseAgeMonths(form.oldPartAgeMonths),
        specs: form.oldPartSpecs,
        defects: form.oldPartDefects,
      },
      imageIds: photos.map((photo) => photo.id),
      contact: {
        name: form.contactName,
        email: form.contactEmail,
        phone: form.contactPhone,
      },
      fulfilment: form.fulfilment,
      addressLine: form.addressLine,
      postcode: form.postcode,
    };
  }

  function validateStep(stepIndex: number): FieldError[] {
    const parsed = tradeInSchema.safeParse(buildDraft());
    if (parsed.success) return [];
    const issues = parsed.error.issues as Array<{
      path: Array<string | number>;
      message: string;
    }>;
    return toTradeInFieldErrors(issues).filter(
      (error) => tradeInStepForField(error.field) === stepIndex,
    );
  }

  const previewAge = parseAgeMonths(form.oldPartAgeMonths);
  const previewEstimate =
    form.oldPartCategory && form.oldPartCondition && form.oldPartBrand.trim()
      ? estimateOldPart({
          category: form.oldPartCategory,
          condition: form.oldPartCondition,
          ageMonths: previewAge,
          brand: form.oldPartBrand,
          partPricePence: selectedPart?.pricePence ?? 0,
        })
      : null;

  const previewPricing =
    selectedPart && previewEstimate
      ? buildExchangePricing({
          partPricePence: selectedPart.pricePence,
          tradeInValuePence: previewEstimate.estimatePence,
          fulfilment: form.fulfilment,
        })
      : null;

  const reviewPricing =
    selectedPart && serverEstimate
      ? buildExchangePricing({
          partPricePence: selectedPart.pricePence,
          tradeInValuePence: serverEstimate.estimatePence,
          fulfilment: form.fulfilment,
        })
      : null;

  async function handleAddPhotos(files: File[]) {
    setUploadError(null);
    setErrors((previous) => previous.filter((error) => error.field !== 'imageIds'));
    setSubmitError(null);
    setUploading(true);
    try {
      for (const file of files) {
        try {
          const record = await uploadImage(file, 'tradein');
          setPhotos((previous) => [
            ...previous,
            { id: record.id, name: file.name, previewUrl: imageUrl(record.id) },
          ]);
        } catch (error) {
          setUploadError(
            error instanceof ApiError
              ? error.message
              : `We could not upload ${file.name}. Check your connection and try again.`,
          );
          break;
        }
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleRemovePhoto(id: string) {
    setPhotos((previous) => previous.filter((photo) => photo.id !== id));
    setErrors((previous) => previous.filter((error) => error.field !== 'imageIds'));
    setUploadError(null);
    setSubmitError(null);
    try {
      await deleteImage(id);
    } catch {
      // The photo is removed from the form either way; an orphaned upload cannot be submitted.
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (step === 3) {
      await confirmRequest();
      return;
    }

    if (step === 2) {
      const nextErrors = validateStep(2);
      setErrors(nextErrors);
      setSubmitError(null);
      if (nextErrors.length > 0) return;

      const part = parts.find((entry) => entry.slug === form.partSlug);
      if (!part) {
        setErrors([
          {
            field: 'partSlug',
            message: 'Choose the part you want',
            targetId: 'field-partSlug',
          },
        ]);
        setStep(0);
        return;
      }

      const ageMonths = parseAgeMonths(form.oldPartAgeMonths);
      setEstimating(true);
      try {
        const result = await estimateTradeIn({
          category: form.oldPartCategory as PartCategory,
          condition: form.oldPartCondition as PartCondition,
          ageMonths,
          brand: form.oldPartBrand.trim(),
          partPricePence: part.pricePence,
        });
        setServerEstimate(result);
        setStep(3);
      } catch (error) {
        setSubmitError(
          error instanceof ApiError
            ? error.message
            : 'We could not confirm the indicative estimate. Check your connection and try again.',
        );
      } finally {
        setEstimating(false);
      }
      return;
    }

    const nextErrors = validateStep(step);
    setErrors(nextErrors);
    setSubmitError(null);
    if (nextErrors.length === 0) {
      setStep((current) => current + 1);
    }
  }

  function goBack() {
    setErrors([]);
    setSubmitError(null);
    setStep((current) => Math.max(0, current - 1));
  }

  async function confirmRequest() {
    const parsed = tradeInSchema.safeParse(buildDraft());
    if (!parsed.success) {
      const issues = parsed.error.issues as Array<{
        path: Array<string | number>;
        message: string;
      }>;
      const fieldErrors = toTradeInFieldErrors(issues);
      setErrors(fieldErrors);
      if (fieldErrors[0]) setStep(tradeInStepForField(fieldErrors[0].field));
      return;
    }

    setSubmitting(true);
    setErrors([]);
    setSubmitError(null);
    setServerEstimate(null);
    try {
      const created = await createExchangeRequest(parsed.data as TradeInCreateInput);
      navigate(`/account/exchanges/${created.id}`, {
        replace: true,
        state: {
          notice: `Exchange request ${created.reference} submitted. We'll review your photos and confirm your trade-in value before you pay.`,
        },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 422 && error.details.length > 0) {
          const fieldErrors = toTradeInFieldErrors(error.details);
          setErrors(fieldErrors);
          if (fieldErrors[0]) setStep(tradeInStepForField(fieldErrors[0].field));
          return;
        }
        if (error.status === 422 && error.code === 'invalid_part') {
          setErrors([
            {
              field: 'partSlug',
              message: error.message,
              targetId: 'field-partSlug',
            },
          ]);
          setStep(0);
          return;
        }
        setSubmitError(error.message);
        return;
      }
      setSubmitError('Your exchange request was not saved. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const selectedEstimate = serverEstimate ?? previewEstimate;
  const selectedPricing =
    serverEstimate && selectedPart
      ? buildExchangePricing({
          partPricePence: selectedPart.pricePence,
          tradeInValuePence: serverEstimate.estimatePence,
          fulfilment: form.fulfilment,
        })
      : previewPricing;

  const partError = errorFor('partSlug');
  const categoryError = errorFor('oldPart.category');
  const brandError = errorFor('oldPart.brand');
  const modelError = errorFor('oldPart.model');
  const conditionError = errorFor('oldPart.condition');
  const ageError = errorFor('oldPart.ageMonths');
  const specsError = errorFor('oldPart.specs');
  const defectsError = errorFor('oldPart.defects');
  const imagesError = errorFor('imageIds');
  const fulfilmentError = errorFor('fulfilment');
  const addressError = errorFor('addressLine');
  const postcodeError = errorFor('postcode');
  const contactNameError = errorFor('contact.name');
  const contactEmailError = errorFor('contact.email');
  const contactPhoneError = errorFor('contact.phone');

  return (
    <section className="booking-page">
      <div className="container">
        <div className="booking-head">
          <p className="eyebrow">Parts Exchange</p>
          <h1>Start an exchange.</h1>
          <p>
            Four short steps. Upload real photos of your old part, get an indicative value, and pay
            only the difference once an assessor confirms it.
          </p>
          <p className="muted">
            Selling an old part yourself instead?{' '}
            <Link to="/market/new">List it on the used-parts market</Link>.
          </p>
        </div>

        <ol className="booking-progress" aria-label="Exchange progress">
          {STEP_LABELS.map((label, index) => {
            const state = index < step ? 'complete' : index === step ? 'current' : 'upcoming';
            return (
              <li
                key={label}
                className={`booking-progress__step booking-progress__step--${state}`}
                aria-current={index === step ? 'step' : undefined}
              >
                <span className="booking-progress__marker">
                  {state === 'complete' ? <Check size={16} aria-hidden="true" /> : index + 1}
                </span>
                <span className="booking-progress__label">
                  <span className="booking-progress__number">Step {index + 1}</span>
                  {label}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="booking-layout">
          <form className="booking-form" onSubmit={handleSubmit} noValidate>
            <ErrorSummary errors={errors} />

            {submitError ? (
              <div className="inline-alert inline-alert--error" role="alert">
                <CircleAlert size={20} aria-hidden="true" />
                <div>
                  <p>{submitError}</p>
                </div>
              </div>
            ) : null}

            <div className="booking-step">
              <div className="booking-step__head">
                <p className="booking-step__count">
                  Step {step + 1} of {STEP_LABELS.length}
                </p>
                <h2 className="booking-step__title" ref={stepHeadingRef} tabIndex={-1}>
                  {STEP_TITLES[step]}
                </h2>
                <p className="booking-step__description">{STEP_DESCRIPTIONS[step]}</p>
              </div>

              {step === 0 ? (
                <>
                  {partsError ? (
                    <div className="inline-alert inline-alert--error" role="alert">
                      <CircleAlert size={19} aria-hidden="true" />
                      <div>
                        <p>We could not load the exchange parts. Check your connection and try again.</p>
                        <button
                          type="button"
                          className="inline-alert__action"
                          onClick={retryParts}
                        >
                          <RefreshCw size={15} aria-hidden="true" />
                          Try again
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {!partsError ? (
                    <>
                      <SelectField
                        id="field-partSlug"
                        label="Replacement exchange part"
                        value={form.partSlug}
                        onChange={(event) => updateField('partSlug', event.target.value)}
                        error={partError}
                        hint="This is the tested ReLoop part you will receive."
                        disabled={partsLoading}
                        required
                      >
                        <option value="">
                          {partsLoading ? 'Loading exchange parts…' : 'Choose the part you want'}
                        </option>
                        {parts.map((part) => (
                          <option key={part.id || part.slug} value={part.slug} disabled={part.stock <= 0}>
                            {part.title} — {formatMoney(part.pricePence)}
                            {part.stock <= 0 ? ' (out of stock)' : ''}
                          </option>
                        ))}
                      </SelectField>

                      {selectedPart ? (
                        <div className="mp-panel mp-panel--cream">
                          <div className="mp-row mp-row--between">
                            <div>
                              <p className="mp-card__kicker">
                                {selectedPart.brand} <span aria-hidden="true">·</span>{' '}
                                {partCategoryLabel(selectedPart.category)}
                              </p>
                              <h3>{selectedPart.title}</h3>
                              <p className="muted">{selectedPart.spec}</p>
                            </div>
                            <span className="mp-price mp-price--sm">
                              {formatMoney(selectedPart.pricePence)}
                              <span className="mp-price-note">Before trade-in credit</span>
                            </span>
                          </div>
                        </div>
                      ) : null}

                      {partsLoading ? (
                        <p className="muted" role="status">
                          Loading exchange parts…
                        </p>
                      ) : null}

                      {!partsLoading && !partsError && parts.length === 0 ? (
                        <div className="inline-alert inline-alert--warning" role="status">
                          <PackageSearch size={19} aria-hidden="true" />
                          <div>
                            <p>No exchange parts are available right now.</p>
                            <p className="inline-alert__small">
                              Try again later, or <Link to="/market">browse the used-parts market</Link>.
                            </p>
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : null}

                  <div className="field-row">
                    <SelectField
                      id="field-oldPartCategory"
                      label="Old part category"
                      value={form.oldPartCategory}
                      onChange={(event) =>
                        updateField('oldPartCategory', event.target.value as PartCategory | '')
                      }
                      error={categoryError}
                      required
                    >
                      <option value="">Choose a category</option>
                      {PART_CATEGORY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </SelectField>

                    <SelectField
                      id="field-oldPartCondition"
                      label="Old part condition"
                      value={form.oldPartCondition}
                      onChange={(event) =>
                        updateField('oldPartCondition', event.target.value as PartCondition | '')
                      }
                      error={conditionError}
                      required
                    >
                      <option value="">Choose a condition</option>
                      {PART_CONDITION_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </SelectField>
                  </div>

                  <div className="field-row">
                    <TextField
                      id="field-oldPartBrand"
                      label="Old part brand"
                      value={form.oldPartBrand}
                      onChange={(event) => updateField('oldPartBrand', event.target.value)}
                      error={brandError}
                      hint="For example Apple, Samsung or Google."
                      autoComplete="off"
                      maxLength={40}
                      required
                    />
                    <TextField
                      id="field-oldPartModel"
                      label="Old part model"
                      value={form.oldPartModel}
                      onChange={(event) => updateField('oldPartModel', event.target.value)}
                      error={modelError}
                      hint="The device it came from, for example iPhone 13."
                      autoComplete="off"
                      maxLength={80}
                      required
                    />
                  </div>

                  <TextField
                    id="field-oldPartAgeMonths"
                    label="Age of the old part (months)"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={240}
                    value={form.oldPartAgeMonths}
                    onChange={(event) => updateField('oldPartAgeMonths', event.target.value)}
                    error={ageError}
                    hint="How old it is in whole months, for example 24."
                    required
                  />

                  <TextAreaField
                    id="field-oldPartSpecs"
                    label="Specs or size"
                    value={form.oldPartSpecs}
                    onChange={(event) => updateField('oldPartSpecs', event.target.value)}
                    error={specsError}
                    hint="Optional. For example storage size, screen size or part number."
                    rows={2}
                    maxLength={300}
                    optional
                  />

                  <TextAreaField
                    id="field-oldPartDefects"
                    label="Faults or wear"
                    value={form.oldPartDefects}
                    onChange={(event) => updateField('oldPartDefects', event.target.value)}
                    error={defectsError}
                    hint='Describe any cracks, scratches, battery issues or faults. Write "none" if there are none.'
                    rows={3}
                    maxLength={1000}
                    required
                  />
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <UploadField
                    id="field-imageIds"
                    label="Photos of your old part"
                    hint="JPEG, PNG or WebP only, up to 8 photos and 8 MB each. Real photos of your actual part — no stock or AI images. These photos stay private to you and the ReLoop assessor."
                    maxFiles={8}
                    items={photos}
                    onAdd={(files) => void handleAddPhotos(files)}
                    onRemove={(id) => void handleRemovePhoto(id)}
                    error={uploadError ?? imagesError}
                  />
                  {uploading ? (
                    <p className="muted" role="status" aria-live="polite">
                      Uploading photos…
                    </p>
                  ) : null}
                  <p className="mp-price-note">
                    Good lighting and a few angles help the assessor confirm your value quickly.
                    Include any damage you described.
                  </p>
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <fieldset
                    className={`choice-fieldset${fulfilmentError ? ' choice-fieldset--error' : ''}`}
                    id="field-fulfilment"
                    tabIndex={-1}
                    aria-describedby={fulfilmentError ? 'field-fulfilment-error' : undefined}
                  >
                    <legend className="choice-fieldset__legend">How will you hand it over?</legend>
                    <div className="segmented segmented--booking" role="group" aria-label="Handover method">
                      <button
                        type="button"
                        className={`segmented__btn${form.fulfilment === 'collection' ? ' is-active' : ''}`}
                        aria-pressed={form.fulfilment === 'collection'}
                        onClick={() => updateField('fulfilment', 'collection')}
                      >
                        <MapPin size={18} aria-hidden="true" />
                        Collection
                      </button>
                      <button
                        type="button"
                        className={`segmented__btn${form.fulfilment === 'postage' ? ' is-active' : ''}`}
                        aria-pressed={form.fulfilment === 'postage'}
                        onClick={() => updateField('fulfilment', 'postage')}
                      >
                        <Truck size={18} aria-hidden="true" />
                        Tracked postage
                      </button>
                    </div>
                    <p className="choice-fieldset__hint">
                      {form.fulfilment === 'postage'
                        ? `Send your old part by tracked postage. A flat ${formatMoney(EXCHANGE_POSTAGE_PENCE)} postage is added to your balance.`
                        : 'Drop your old part at the London studio. Collection is free.'}
                    </p>
                    {fulfilmentError ? (
                      <p id="field-fulfilment-error" className="field__error">
                        <CircleAlert size={16} aria-hidden="true" />
                        <span>{fulfilmentError}</span>
                      </p>
                    ) : null}
                  </fieldset>

                  {form.fulfilment === 'postage' ? (
                    <div className="postal-fields">
                      <h3>Where is the part kept?</h3>
                      <TextField
                        id="field-addressLine"
                        label="Address"
                        value={form.addressLine}
                        onChange={(event) => updateField('addressLine', event.target.value)}
                        error={addressError}
                        hint="Include your flat or room number if needed."
                        autoComplete="street-address"
                        maxLength={120}
                        required
                      />
                      <TextField
                        id="field-postcode"
                        label="Postcode"
                        value={form.postcode}
                        onChange={(event) => updateField('postcode', event.target.value)}
                        error={postcodeError}
                        autoComplete="postal-code"
                        maxLength={12}
                        required
                      />
                    </div>
                  ) : null}

                  <div className="field-row">
                    <TextField
                      id="field-contactName"
                      label="Your name"
                      value={form.contactName}
                      onChange={(event) => updateField('contactName', event.target.value)}
                      error={contactNameError}
                      autoComplete="name"
                      maxLength={80}
                      required
                    />
                    <TextField
                      id="field-contactEmail"
                      label="Email address"
                      type="email"
                      inputMode="email"
                      value={form.contactEmail}
                      onChange={(event) => updateField('contactEmail', event.target.value)}
                      error={contactEmailError}
                      autoComplete="email"
                      required
                    />
                  </div>

                  <TextField
                    id="field-contactPhone"
                    label="Phone number"
                    type="tel"
                    inputMode="tel"
                    value={form.contactPhone}
                    onChange={(event) => updateField('contactPhone', event.target.value)}
                    error={contactPhoneError}
                    hint="So the studio can arrange collection or postage if needed."
                    autoComplete="tel"
                    maxLength={20}
                    required
                  />
                </>
              ) : null}

              {step === 3 ? (
                <div className="review-stack">
                  <section className="review-card" aria-labelledby="review-old-part">
                    <div className="review-card__head">
                      <h3 id="review-old-part">Your old part</h3>
                      <button type="button" className="text-button" onClick={() => setStep(0)}>
                        Edit{' '}
                        <span className="visually-hidden">old part details</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Replacement part</dt>
                        <dd>
                          {selectedPart
                            ? `${selectedPart.title} · ${formatMoney(selectedPart.pricePence)}`
                            : 'Not chosen'}
                        </dd>
                      </div>
                      <div>
                        <dt>Old part</dt>
                        <dd>
                          {form.oldPartBrand} {form.oldPartModel}
                        </dd>
                      </div>
                      <div>
                        <dt>Category &amp; condition</dt>
                        <dd>
                          {form.oldPartCategory ? partCategoryLabel(form.oldPartCategory) : ''} ·{' '}
                          {form.oldPartCondition ? partConditionLabel(form.oldPartCondition) : ''}
                        </dd>
                      </div>
                      <div>
                        <dt>Age</dt>
                        <dd>{formatAge(previewAge)}</dd>
                      </div>
                      {form.oldPartSpecs.trim() ? (
                        <div>
                          <dt>Specs</dt>
                          <dd>{form.oldPartSpecs.trim()}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt>Faults &amp; wear</dt>
                        <dd>{form.oldPartDefects.trim()}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="review-card" aria-labelledby="review-photos">
                    <div className="review-card__head">
                      <h3 id="review-photos">Photos</h3>
                      <button type="button" className="text-button" onClick={() => setStep(1)}>
                        Edit{' '}
                        <span className="visually-hidden">your photos</span>
                      </button>
                    </div>
                    <p className="muted">
                      {photos.length} {photos.length === 1 ? 'photo' : 'photos'} added. Private to
                      you and the ReLoop assessor.
                    </p>
                    <div className="upload-field__previews">
                      {photos.map((photo) => (
                        <div key={photo.id} className="upload-field__preview">
                          <img src={photo.previewUrl} alt={`Old-part photo: ${photo.name}`} />
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="review-card" aria-labelledby="review-handover">
                    <div className="review-card__head">
                      <h3 id="review-handover">Handover &amp; contact</h3>
                      <button type="button" className="text-button" onClick={() => setStep(2)}>
                        Edit{' '}
                        <span className="visually-hidden">handover and contact details</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Handover</dt>
                        <dd>{fulfilmentLabel(form.fulfilment)}</dd>
                      </div>
                      {form.fulfilment === 'postage' ? (
                        <div>
                          <dt>Collection address</dt>
                          <dd>
                            {form.addressLine.trim()}, {form.postcode.trim().toUpperCase()}
                          </dd>
                        </div>
                      ) : null}
                      <div>
                        <dt>Name</dt>
                        <dd>{form.contactName.trim()}</dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{form.contactEmail.trim()}</dd>
                      </div>
                      <div>
                        <dt>Phone</dt>
                        <dd>{form.contactPhone.trim()}</dd>
                      </div>
                    </dl>
                  </section>

                  {selectedPart && reviewPricing ? (
                    <ExchangeSummary
                      pricing={reviewPricing}
                      title="Indicative exchange breakdown"
                      note="Indicative only. The confirmed trade-in value is set after an assessor checks your photos, and you will see the final balance before paying."
                    />
                  ) : (
                    <div className="inline-alert inline-alert--error" role="alert">
                      <CircleAlert size={19} aria-hidden="true" />
                      <div>
                        <p>We need to confirm your indicative estimate before you can submit.</p>
                        <button type="button" className="inline-alert__action" onClick={() => setStep(2)}>
                          Go back to handover
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="mp-price-note">
                    <ShieldCheck size={16} aria-hidden="true" /> Submitting does not charge you.
                    Payment is only taken after an assessor approves your trade-in value.
                  </p>
                </div>
              ) : null}
            </div>

            <div className="booking-nav">
              {step > 0 ? (
                <button type="button" className="btn btn--outline" onClick={goBack} disabled={submitting}>
                  <ArrowLeft size={18} aria-hidden="true" />
                  Back
                </button>
              ) : (
                <Link to="/exchange/parts" className="btn btn--ghost">
                  Browse exchange parts
                </Link>
              )}
              <button
                type="submit"
                className="btn btn--primary"
                disabled={submitting || uploading || estimating}
              >
                {step === 3
                  ? submitting
                    ? 'Submitting exchange request…'
                    : 'Submit exchange request'
                  : step === 2 && estimating
                    ? 'Calculating estimate…'
                    : 'Continue'}
                {step === 3 ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  <ArrowRight size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          </form>

          <aside className="booking-summary" aria-label="Exchange summary">
            <div className="booking-summary__head">
              <p className="booking-summary__kicker">Your exchange</p>
              <span className="booking-summary__badge">Indicative</span>
            </div>

            {selectedPart ? (
              <>
                <div className="booking-summary__repair">
                  <span className="booking-summary__icon">
                    <PackageSearch size={22} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{selectedPart.title}</strong>
                    <small>
                      {selectedPart.brand} · {partCategoryLabel(selectedPart.category)}
                    </small>
                  </div>
                </div>

                <dl className="booking-summary__list">
                  <div>
                    <dt>Part price</dt>
                    <dd>{formatMoney(selectedPart.pricePence)}</dd>
                  </div>
                  <div>
                    <dt>Indicative credit</dt>
                    <dd>
                      {selectedEstimate ? `−${formatMoney(selectedEstimate.estimatePence)}` : 'Add old-part details'}
                    </dd>
                  </div>
                  <div>
                    <dt>Handover</dt>
                    <dd>{fulfilmentLabel(form.fulfilment)}</dd>
                  </div>
                  <div>
                    <dt>Photos</dt>
                    <dd>
                      {photos.length} of 8
                    </dd>
                  </div>
                </dl>

                <div className="booking-summary__total">
                  <span>Estimated to pay</span>
                  <strong>
                    {selectedPricing ? formatMoney(selectedPricing.payablePence) : '—'}
                  </strong>
                </div>
                {form.fulfilment === 'postage' ? (
                  <p className="booking-summary__saving">
                    Includes {formatMoney(EXCHANGE_POSTAGE_PENCE)} tracked postage
                  </p>
                ) : null}
              </>
            ) : (
              <div className="booking-summary__empty">
                <p>Choose a replacement exchange part and your indicative breakdown will appear here.</p>
              </div>
            )}

            <div className="booking-summary__assurances">
              <p>
                <Check size={15} aria-hidden="true" />
                Value confirmed before you pay
              </p>
              <p>
                <Check size={15} aria-hidden="true" />
                Real photos only, kept private
              </p>
              <p>
                <Check size={15} aria-hidden="true" />
                No service fee · £0
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

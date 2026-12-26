import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  ImageOff,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { listingSchema } from '../../../shared/parts-validation.js';
import { MARKETPLACE_POSTAGE_PENCE } from '../../../shared/marketplace-pricing.js';
import type {
  FieldError,
  Listing,
  ListingInput,
  PartCategory,
  PartCondition,
} from '../../types';
import { createListing, deleteImage, updateListing, uploadImage } from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import {
  PART_CATEGORY_OPTIONS,
  PART_CONDITION_OPTIONS,
  partCategoryLabel,
  partConditionLabel,
} from '../../lib/exchange';
import {
  listingFieldId,
  listingStepForField,
  parseListingPriceInput,
  penceToPoundsInput,
  toListingFieldErrors,
} from '../../lib/market';
import { formatMoney } from '../../lib/money';
import { imageUrl } from '../../lib/images';
import { usePageTitle } from '../../lib/usePageTitle';
import { SelectField, TextAreaField, TextField } from '../../components/Field';
import { ErrorSummary } from '../../components/ErrorSummary';
import { UploadField, type UploadItem } from '../../components/parts/UploadField';

const STEP_LABELS = ['Part details', 'Photos', 'Condition & price', 'Review'];
const STEP_TITLES = [
  'What are you selling?',
  'Add real photos of the actual part',
  'Condition, price and defects',
  'Review and publish',
];
const STEP_DESCRIPTIONS = [
  'Tell buyers what the part is and which device it fits.',
  'Upload 1 to 6 photos of your actual part. Listing photos are public — anyone can see them on your listing.',
  'Be honest about wear and set the price you want. Buyers see your disclosed defects before they buy.',
  'Check everything over. Your listing goes live straight away with your photos and price.',
];

interface ListingFormState {
  title: string;
  category: PartCategory | '';
  brand: string;
  model: string;
  condition: PartCondition | '';
  price: string;
  description: string;
  defects: string;
  compatibility: string;
}

const ERROR_FIELD_BY_KEY: Record<keyof ListingFormState, string> = {
  title: 'title',
  category: 'category',
  brand: 'brand',
  model: 'model',
  condition: 'condition',
  price: 'pricePence',
  description: 'description',
  defects: 'defects',
  compatibility: 'compatibility',
};

interface ListingFormProps {
  mode: 'create' | 'edit';
  listing?: Listing;
}

export function ListingForm({ mode, listing }: ListingFormProps) {
  usePageTitle(mode === 'edit' ? 'Edit listing — ReLoop Tech' : 'List a used part — ReLoop Tech');
  const navigate = useNavigate();
  const isEdit = mode === 'edit';

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ListingFormState>(() => ({
    title: listing?.title ?? '',
    category: listing?.category ?? '',
    brand: listing?.brand ?? '',
    model: listing?.model ?? '',
    condition: listing?.condition ?? '',
    price: listing ? penceToPoundsInput(listing.pricePence) : '',
    description: listing?.description ?? '',
    defects: listing?.defects ?? '',
    compatibility: listing?.compatibility ?? '',
  }));

  const [photos, setPhotos] = useState<UploadItem[]>(() =>
    (listing?.imageIds ?? []).map((imageId, index) => ({
      id: imageId,
      name: `Listing photo ${index + 1}`,
      previewUrl: imageUrl(imageId),
    })),
  );
  // Photos that were already attached to a saved listing stay referenced until
  // the edit succeeds. Deleting them on click would always fail the server's
  // "image in use" check and leave orphaned files after the listing is saved.
  const persistedPhotoIds = useRef(new Set(listing?.imageIds ?? []));
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [errors, setErrors] = useState<FieldError[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const hasMounted = useRef(false);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    if (errors.length === 0) {
      stepHeadingRef.current?.focus();
    }
    // Only move focus when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function errorFor(field: string): string | undefined {
    return errors.find((error) => error.field === field)?.message;
  }

  function updateField<K extends keyof ListingFormState>(key: K, value: ListingFormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    const errorField = ERROR_FIELD_BY_KEY[key];
    setErrors((previous) => previous.filter((error) => error.field !== errorField));
    setSubmitError(null);
  }

  function collectErrors(): FieldError[] {
    const priceResult = parseListingPriceInput(form.price);
    const draft = {
      title: form.title,
      category: form.category,
      brand: form.brand,
      model: form.model,
      condition: form.condition,
      pricePence: priceResult.ok ? priceResult.pence : 0,
      description: form.description,
      defects: form.defects,
      compatibility: form.compatibility,
      imageIds: photos.map((photo) => photo.id),
    };
    const parsed = listingSchema.safeParse(draft);
    let fieldErrors: FieldError[] = [];
    if (!parsed.success) {
      const issues = parsed.error.issues as Array<{
        path: Array<string | number>;
        message: string;
      }>;
      fieldErrors = toListingFieldErrors(issues);
    }
    if (!priceResult.ok) {
      fieldErrors = fieldErrors.filter((error) => error.field !== 'pricePence');
      fieldErrors.push({
        field: 'pricePence',
        message: priceResult.message ?? 'Enter your price',
        targetId: listingFieldId('pricePence'),
      });
    }
    return fieldErrors;
  }

  function validateStep(stepIndex: number): FieldError[] {
    return collectErrors().filter(
      (error) => listingStepForField(error.field) === stepIndex,
    );
  }

  async function handleAddPhotos(files: File[]) {
    setUploadError(null);
    setErrors((previous) => previous.filter((error) => error.field !== 'imageIds'));
    setSubmitError(null);
    setUploading(true);
    try {
      for (const file of files) {
        try {
          const record = await uploadImage(file, 'listing');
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
    if (persistedPhotoIds.current.has(id)) return;
    try {
      await deleteImage(id);
    } catch {
      // The photo is removed from the form either way; an unreferenced upload cannot be saved.
    }
  }

  async function confirmSave() {
    const allErrors = collectErrors();
    if (allErrors.length > 0) {
      setErrors(allErrors);
      setSubmitError(null);
      setStep(listingStepForField(allErrors[0].field));
      return;
    }

    const priceResult = parseListingPriceInput(form.price);
    if (!priceResult.ok || priceResult.pence === undefined) return;

    const input: ListingInput = {
      title: form.title.trim(),
      category: form.category as PartCategory,
      brand: form.brand.trim(),
      model: form.model.trim(),
      condition: form.condition as PartCondition,
      pricePence: priceResult.pence,
      description: form.description.trim(),
      defects: form.defects.trim(),
      compatibility: form.compatibility.trim(),
      imageIds: photos.map((photo) => photo.id),
    };

    setSubmitting(true);
    setErrors([]);
    setSubmitError(null);
    try {
      const saved = isEdit && listing ? await updateListing(listing.id, input) : await createListing(input);
      if (isEdit && listing) {
        const keptIds = new Set(saved.imageIds ?? input.imageIds);
        const removedIds = listing.imageIds.filter((imageId) => !keptIds.has(imageId));
        await Promise.allSettled(removedIds.map((imageId) => deleteImage(imageId)));
      }
      const notice = isEdit
        ? `Listing "${saved.title}" updated. Your changes are live.`
        : `Listing "${saved.title}" is live on the used parts marketplace.`;
      navigate(`/market/${encodeURIComponent(saved.id)}`, {
        replace: true,
        state: { notice },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 422 && error.details.length > 0) {
          const fieldErrors = toListingFieldErrors(error.details);
          setErrors(fieldErrors);
          if (fieldErrors[0]) setStep(listingStepForField(fieldErrors[0].field));
          return;
        }
        setSubmitError(error.message);
        return;
      }
      setSubmitError(
        isEdit
          ? 'Your changes were not saved. Check your connection and try again.'
          : 'Your listing was not published. Check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (step === 3) {
      await confirmSave();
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

  const priceResult = parseListingPriceInput(form.price);
  const previewPrice = priceResult.ok && priceResult.pence !== undefined ? priceResult.pence : null;

  const titleError = errorFor('title');
  const categoryError = errorFor('category');
  const brandError = errorFor('brand');
  const modelError = errorFor('model');
  const conditionError = errorFor('condition');
  const priceError = errorFor('pricePence');
  const descriptionError = errorFor('description');
  const defectsError = errorFor('defects');
  const compatibilityError = errorFor('compatibility');
  const imagesError = errorFor('imageIds');

  const backHref = isEdit && listing ? `/market/${encodeURIComponent(listing.id)}` : '/market';

  return (
    <section className="booking-page">
      <div className="container">
        <div className="booking-head">
          <p className="eyebrow">Used parts marketplace</p>
          <h1>{isEdit ? 'Edit your listing.' : 'List a used part.'}</h1>
          <p>
            {isEdit
              ? 'Update the details of your listing. Buyers will see the changes straight away.'
              : 'Sell an old or unused part with your own real photos, your condition notes and your price. Listing photos are public.'}
          </p>
          <p className="muted">
            Looking to trade in against a tested ReLoop part instead?{' '}
            <Link to="/exchange">Start an exchange</Link>.
          </p>
        </div>

        <ol className="booking-progress" aria-label="Listing progress">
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
                  <TextField
                    id="field-title"
                    label="Listing title"
                    value={form.title}
                    onChange={(event) => updateField('title', event.target.value)}
                    error={titleError}
                    hint="What is it and which device does it fit? For example: iPhone 13 OLED screen."
                    autoComplete="off"
                    maxLength={120}
                    required
                  />

                  <SelectField
                    id="field-category"
                    label="Part category"
                    value={form.category}
                    onChange={(event) =>
                      updateField('category', event.target.value as PartCategory | '')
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

                  <div className="field-row">
                    <TextField
                      id="field-brand"
                      label="Brand"
                      value={form.brand}
                      onChange={(event) => updateField('brand', event.target.value)}
                      error={brandError}
                      hint="For example Apple, Samsung or Google."
                      autoComplete="off"
                      maxLength={40}
                      required
                    />
                    <TextField
                      id="field-model"
                      label="Model"
                      value={form.model}
                      onChange={(event) => updateField('model', event.target.value)}
                      error={modelError}
                      hint="The device it came from, for example iPhone 13."
                      autoComplete="off"
                      maxLength={80}
                      required
                    />
                  </div>
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <div className="mp-notice mp-notice--info" role="note">
                    <ShieldCheck size={19} aria-hidden="true" />
                    <span>
                      <strong>Your listing photos are public.</strong> Anyone can see them on your
                      listing and open them at full size. Only upload real photos of the actual part
                      you are selling — never stock or AI images.
                    </span>
                  </div>
                  <UploadField
                    id="field-imageIds"
                    label="Photos of the actual part"
                    hint="JPEG, PNG or WebP only, 1 to 6 photos and 8 MB each. These photos are public."
                    maxFiles={6}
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
                    Show the whole part and any scratches or damage you describe. Photos are stored
                    byte-for-byte as you uploaded them.
                  </p>
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <SelectField
                    id="field-condition"
                    label="Condition"
                    value={form.condition}
                    onChange={(event) =>
                      updateField('condition', event.target.value as PartCondition | '')
                    }
                    error={conditionError}
                    hint="Be honest — buyers rely on this to compare parts."
                    required
                  >
                    <option value="">Choose a condition</option>
                    {PART_CONDITION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </SelectField>

                  <TextField
                    id="field-price"
                    label="Price (£)"
                    type="text"
                    inputMode="decimal"
                    value={form.price}
                    onChange={(event) => updateField('price', event.target.value)}
                    error={priceError}
                    hint={`Between £1 and £2,000. Buyers pay this price; tracked postage adds ${formatMoney(MARKETPLACE_POSTAGE_PENCE)}.`}
                    autoComplete="off"
                    maxLength={12}
                    required
                  />

                  <TextAreaField
                    id="field-description"
                    label="Description"
                    value={form.description}
                    onChange={(event) => updateField('description', event.target.value)}
                    error={descriptionError}
                    hint="What the part is, how it was used and anything a buyer should know."
                    rows={4}
                    maxLength={2000}
                    required
                  />

                  <TextAreaField
                    id="field-defects"
                    label="Disclosed defects or wear"
                    value={form.defects}
                    onChange={(event) => updateField('defects', event.target.value)}
                    error={defectsError}
                    hint='Describe any scratches, cracks or faults. Write "none" if there are none.'
                    rows={3}
                    maxLength={1000}
                    required
                  />

                  <TextAreaField
                    id="field-compatibility"
                    label="Compatibility"
                    value={form.compatibility}
                    onChange={(event) => updateField('compatibility', event.target.value)}
                    error={compatibilityError}
                    hint="Optional. Which devices or models does it fit?"
                    rows={2}
                    maxLength={200}
                    optional
                  />
                </>
              ) : null}

              {step === 3 ? (
                <div className="review-stack">
                  <section className="review-card" aria-labelledby="listing-review-part">
                    <div className="review-card__head">
                      <h3 id="listing-review-part">Part details</h3>
                      <button type="button" className="text-button" onClick={() => setStep(0)}>
                        Edit <span className="visually-hidden">part details</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Title</dt>
                        <dd>{form.title.trim()}</dd>
                      </div>
                      <div>
                        <dt>Brand &amp; model</dt>
                        <dd>
                          {form.brand.trim()} {form.model.trim()}
                        </dd>
                      </div>
                      <div>
                        <dt>Category</dt>
                        <dd>{form.category ? partCategoryLabel(form.category) : ''}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="review-card" aria-labelledby="listing-review-photos">
                    <div className="review-card__head">
                      <h3 id="listing-review-photos">Photos</h3>
                      <button type="button" className="text-button" onClick={() => setStep(1)}>
                        Edit <span className="visually-hidden">listing photos</span>
                      </button>
                    </div>
                    <p className="muted">
                      {photos.length} {photos.length === 1 ? 'photo' : 'photos'} added. These photos
                      are public.
                    </p>
                    {photos.length > 0 ? (
                      <div className="upload-field__previews">
                        {photos.map((photo) => (
                          <div key={photo.id} className="upload-field__preview">
                            <img src={photo.previewUrl} alt={`Listing photo: ${photo.name}`} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="inline-alert inline-alert--warning">
                        <ImageOff size={18} aria-hidden="true" />
                        <span>No photos added yet.</span>
                      </p>
                    )}
                  </section>

                  <section className="review-card" aria-labelledby="listing-review-condition">
                    <div className="review-card__head">
                      <h3 id="listing-review-condition">Condition, price &amp; defects</h3>
                      <button type="button" className="text-button" onClick={() => setStep(2)}>
                        Edit <span className="visually-hidden">condition, price and defects</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Condition</dt>
                        <dd>{form.condition ? partConditionLabel(form.condition) : ''}</dd>
                      </div>
                      <div>
                        <dt>Price</dt>
                        <dd>{previewPrice !== null ? formatMoney(previewPrice) : 'Not set'}</dd>
                      </div>
                      <div>
                        <dt>Description</dt>
                        <dd>{form.description.trim()}</dd>
                      </div>
                      <div>
                        <dt>Disclosed defects</dt>
                        <dd>{form.defects.trim()}</dd>
                      </div>
                      {form.compatibility.trim() ? (
                        <div>
                          <dt>Compatibility</dt>
                          <dd>{form.compatibility.trim()}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </section>

                  <p className="mp-price-note">
                    <ShieldCheck size={16} aria-hidden="true" /> Publishing is free. Photos and
                    details are public the moment your listing goes live.
                  </p>
                </div>
              ) : null}
            </div>

            <div className="booking-nav">
              {step > 0 ? (
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={goBack}
                  disabled={submitting}
                >
                  <ArrowLeft size={18} aria-hidden="true" />
                  Back
                </button>
              ) : (
                <Link to={backHref} className="btn btn--ghost">
                  Cancel
                </Link>
              )}
              <button
                type="submit"
                className="btn btn--primary"
                disabled={submitting || uploading}
              >
                {step === 3
                  ? submitting
                    ? isEdit
                      ? 'Saving changes…'
                      : 'Publishing listing…'
                    : isEdit
                      ? 'Save changes'
                      : 'Publish listing'
                  : 'Continue'}
                {step === 3 ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  <ArrowRight size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          </form>

          <aside className="booking-summary" aria-label="Listing summary">
            <div className="booking-summary__head">
              <p className="booking-summary__kicker">Your listing</p>
              <span className="booking-summary__badge">Preview</span>
            </div>

            {form.title.trim() || previewPrice !== null ? (
              <>
                <div className="booking-summary__repair">
                  <span className="booking-summary__icon">
                    <Tag size={22} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{form.title.trim() || 'Untitled listing'}</strong>
                    <small>
                      {[form.brand.trim(), form.model.trim()].filter(Boolean).join(' ') || 'Brand and model'}
                    </small>
                  </div>
                </div>

                <dl className="booking-summary__list">
                  <div>
                    <dt>Category</dt>
                    <dd>{form.category ? partCategoryLabel(form.category) : 'Not chosen'}</dd>
                  </div>
                  <div>
                    <dt>Condition</dt>
                    <dd>{form.condition ? partConditionLabel(form.condition) : 'Not chosen'}</dd>
                  </div>
                  <div>
                    <dt>Photos</dt>
                    <dd>{photos.length} of 6</dd>
                  </div>
                </dl>

                <div className="booking-summary__total">
                  <span>Your price</span>
                  <strong>{previewPrice !== null ? formatMoney(previewPrice) : '—'}</strong>
                </div>
              </>
            ) : (
              <div className="booking-summary__empty">
                <p>Start with a title and photos — your listing preview will appear here.</p>
              </div>
            )}

            <div className="booking-summary__assurances">
              <p>
                <Check size={15} aria-hidden="true" />
                Real photos only, public on your listing
              </p>
              <p>
                <Check size={15} aria-hidden="true" />
                You set the price, buyers pay postage if posted
              </p>
              <p>
                <Check size={15} aria-hidden="true" />
                No seller fee to list
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

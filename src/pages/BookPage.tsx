import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  GraduationCap,
  Laptop,
  MapPin,
  RefreshCw,
  Smartphone,
  Truck,
} from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import { calculateQuote } from '../../shared/pricing.js';
import { detailsSchema } from '../../shared/validation.js';
import type { BookingRequest, Catalog, Category, FieldError, MethodId } from '../types';
import { getMethodById, getRepairById } from '../data/catalog';
import { createBooking, ApiError } from '../lib/api';
import { saveLastBooking } from '../lib/session';
import {
  fieldIdFor,
  formatDateLong,
  formatDayMonth,
  formatGBP as formatCurrency,
  formatWeekday,
  getStudentDiscountStatus,
  studentStatusLabel,
  toFieldErrors,
} from '../lib/format';
import { useAvailability } from '../lib/useAvailability';
import { usePageTitle } from '../lib/usePageTitle';
import { ErrorSummary } from '../components/ErrorSummary';
import { SelectField, TextAreaField, TextField } from '../components/Field';
import { RepairIcon } from '../components/RepairIcon';
import { RepairOrReplaceAdvice } from '../components/RepairOrReplaceAdvice';

const catalog = rawCatalog as Catalog;

const STEP_LABELS = ['Repair', 'Handover', 'Details', 'Review'];
const STEP_TITLES = [
  'What needs fixing?',
  'How would you like to hand it over?',
  'Who are we fixing it for?',
  'Check everything over.',
];
const STEP_DESCRIPTIONS = [
  'Choose the repair and tell us whether to apply the student discount.',
  'Pick a handover method, then a date and time that works around your timetable.',
  'We only ask for what we need to look after your device and keep you updated.',
  'Your details are ready. Confirm the booking and we will save your slot.',
];

const METHOD_ICONS = {
  studio: MapPin,
  popup: GraduationCap,
  postal: Truck,
};

interface BookingFormState {
  repairId: string;
  isStudent: boolean;
  method: MethodId;
  date: string;
  slot: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  brand: string;
  model: string;
  notes: string;
  addressLine: string;
  postcode: string;
  termsAccepted: boolean;
}

function getInitialForm(searchParams: URLSearchParams): BookingFormState {
  const repairParam = searchParams.get('repair') ?? '';
  const repair = getRepairById(repairParam);
  const methodParam = searchParams.get('method') ?? 'studio';
  const method = catalog.methods.some((entry) => entry.id === methodParam)
    ? (methodParam as MethodId)
    : 'studio';

  return {
    repairId: repair?.id ?? '',
    isStudent: searchParams.get('student') === '1',
    method,
    date: '',
    slot: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    brand: '',
    model: '',
    notes: '',
    addressLine: '',
    postcode: '',
    termsAccepted: false,
  };
}

function makeError(field: string, message: string): FieldError {
  return { field, message, targetId: fieldIdFor(field) };
}

export function BookPage() {
  usePageTitle('Book a repair — ReLoop Tech');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<BookingFormState>(() => getInitialForm(searchParams));
  const [repairCategory, setRepairCategory] = useState<Category>(() => getRepairById(form.repairId)?.category ?? 'phone');
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const hasMounted = useRef(false);
  // Dates are only needed from step 2 onwards; avoid an unnecessary request
  // when someone opens the booking page and has not chosen a repair yet.
  const availability = useAvailability(form.method, step >= 1);

  const repair = getRepairById(form.repairId);
  const quote = repair ? calculateQuote(catalog, repair.id, form.isStudent) : null;
  const method = getMethodById(form.method);
  const studentStatus = getStudentDiscountStatus(form.isStudent, form.email);
  const selectedDay = availability.data?.days.find((day) => day.date === form.date);
  const selectedSlot = selectedDay?.slots.find((slot) => slot.time === form.slot);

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

  function errorFor(field: string): string | undefined {
    return errors.find((error) => error.field === field)?.message;
  }

  function updateField<K extends keyof BookingFormState>(key: K, value: BookingFormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => previous.filter((error) => error.field !== key));
    setSubmitError(null);
  }

  function chooseRepairCategory(category: Category) {
    setRepairCategory(category);
    const current = getRepairById(form.repairId);
    if (current && current.category !== category) {
      updateField('repairId', '');
    }
  }

  function chooseMethod(nextMethod: MethodId) {
    if (nextMethod === form.method) return;
    setForm((previous) => ({ ...previous, method: nextMethod, date: '', slot: '' }));
    setErrors([]);
    setSubmitError(null);
  }

  function chooseDate(date: string) {
    const day = availability.data?.days.find((entry) => entry.date === date);
    const nextSlot = form.method === 'postal' ? (day?.slots[0]?.time ?? '') : '';
    setForm((previous) => ({ ...previous, date, slot: nextSlot }));
    setErrors((previous) => previous.filter((error) => error.field !== 'date' && error.field !== 'slot'));
    setSubmitError(null);
  }

  function chooseSlot(slot: string) {
    updateField('slot', slot);
  }

  function validateStep(currentStep: number): FieldError[] {
    if (currentStep === 0) {
      return form.repairId ? [] : [makeError('repairId', 'Choose a repair to continue')];
    }

    if (currentStep === 1) {
      const nextErrors: FieldError[] = [];
      if (!form.date) {
        nextErrors.push(makeError('date', 'Choose a date for your handover'));
      } else if (availability.data && !availability.data.days.some((day) => day.date === form.date)) {
        nextErrors.push(makeError('date', 'That date is no longer available. Choose another date.'));
      }

      if (!form.slot) {
        nextErrors.push(makeError('slot', 'Choose a time for your handover'));
      } else if (availability.data && selectedDay && !selectedSlot?.available) {
        nextErrors.push(makeError('slot', 'That time is no longer available. Choose another time.'));
      }

      return nextErrors;
    }

    if (currentStep === 2) {
      const parsed = detailsSchema.safeParse({
        method: form.method,
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone,
        brand: form.brand,
        model: form.model,
        notes: form.notes,
        addressLine: form.addressLine,
        postcode: form.postcode,
        termsAccepted: form.termsAccepted,
      });

      return parsed.success ? [] : toFieldErrors(parsed.error.issues);
    }

    return [];
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (step === 3) {
      void confirmBooking();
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

  async function confirmBooking() {
    setSubmitting(true);
    setErrors([]);
    setSubmitError(null);

    const payload: BookingRequest = {
      ...form,
      repairId: form.repairId,
    };

    try {
      const booking = await createBooking(payload);
      saveLastBooking(booking);
      navigate(`/booking/${booking.reference}`, { state: { booking }, replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409 && error.code === 'slot_unavailable') {
          setForm((previous) => ({ ...previous, date: '', slot: '' }));
          setStep(1);
          setSubmitError(`${error.message} We refreshed the available times, so choose another slot.`);
          availability.retry();
          return;
        }

        if (error.status === 422 && error.details.length > 0) {
          const fieldErrors: FieldError[] = error.details.map((detail) => ({
            field: detail.field,
            message: detail.message,
            targetId: fieldIdFor(detail.field),
          }));
          setErrors(fieldErrors);
          const firstField = fieldErrors[0]?.field;
          if (firstField === 'repairId') setStep(0);
          else if (['method', 'date', 'slot'].includes(firstField)) setStep(1);
          else setStep(2);
          return;
        }

        setSubmitError(error.message);
        return;
      }

      setSubmitError('Your booking was not saved. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const categoryRepairs = catalog.repairs.filter((entry) => entry.category === repairCategory);
  const availableCount = selectedDay?.slots.filter((slot) => slot.available).length ?? 0;
  const dateError = errorFor('date');
  const slotError = errorFor('slot');
  const repairError = errorFor('repairId');
  const methodError = errorFor('method');

  return (
    <section className="booking-page">
      <div className="container">
        <div className="booking-head">
          <p className="eyebrow">Book a repair</p>
          <h1>Let&apos;s get your device back in the loop.</h1>
          <p>Four short steps. No payment now, and a clear quote before any work starts.</p>
        </div>

        <ol className="booking-progress" aria-label="Booking progress">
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
                  {step === 1 ? (
                    <button type="button" className="inline-alert__action" onClick={() => availability.retry()}>
                      <RefreshCw size={15} aria-hidden="true" />
                      Refresh available times
                    </button>
                  ) : null}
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
                  <fieldset
                    className={`choice-fieldset${repairError ? ' choice-fieldset--error' : ''}`}
                    id="field-repairId"
                    tabIndex={-1}
                    aria-describedby={repairError ? 'field-repairId-error' : undefined}
                  >
                    <legend className="choice-fieldset__legend">Which repair do you need?</legend>
                    <p className="choice-fieldset__hint">
                      Not sure? Choose a diagnostic and we will find the starting point.
                    </p>

                    <div className="segmented segmented--booking" role="group" aria-label="Device type">
                      <button
                        type="button"
                        className={`segmented__btn${repairCategory === 'phone' ? ' is-active' : ''}`}
                        aria-pressed={repairCategory === 'phone'}
                        onClick={() => chooseRepairCategory('phone')}
                      >
                        <Smartphone size={18} aria-hidden="true" />
                        Phone
                      </button>
                      <button
                        type="button"
                        className={`segmented__btn${repairCategory === 'laptop' ? ' is-active' : ''}`}
                        aria-pressed={repairCategory === 'laptop'}
                        onClick={() => chooseRepairCategory('laptop')}
                      >
                        <Laptop size={18} aria-hidden="true" />
                        Laptop
                      </button>
                    </div>

                    <div className="repair-choice-grid">
                      {categoryRepairs.map((option) => {
                        const optionQuote = calculateQuote(catalog, option.id, form.isStudent);
                        const selected = form.repairId === option.id;
                        return (
                          <label
                            key={option.id}
                            className={`repair-choice${selected ? ' is-selected' : ''}`}
                          >
                            <input
                              type="radio"
                              name="repairId"
                              value={option.id}
                              checked={selected}
                              onChange={() => updateField('repairId', option.id)}
                              className="repair-choice__input"
                            />
                            <span className="repair-choice__icon">
                              <RepairIcon repairId={option.id} size={22} />
                            </span>
                            <span className="repair-choice__body">
                              <strong>{option.name}</strong>
                              <small>{option.tagline}</small>
                              <span className="repair-choice__meta">{option.duration}</span>
                            </span>
                            <span className="repair-choice__price">
                              {form.isStudent ? <s>{formatCurrency(option.price * 100)}</s> : null}
                              <strong>{formatCurrency(optionQuote?.totalPence ?? option.price * 100)}</strong>
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {repairError ? (
                      <p id="field-repairId-error" className="field__error">
                        <CircleAlert size={16} aria-hidden="true" />
                        <span>{repairError}</span>
                      </p>
                    ) : null}
                  </fieldset>

                  <label className="student-toggle student-toggle--booking" htmlFor="booking-student">
                    <input
                      id="booking-student"
                      type="checkbox"
                      checked={form.isStudent}
                      onChange={(event) => updateField('isStudent', event.target.checked)}
                    />
                    <span className="student-toggle__box" aria-hidden="true">
                      <GraduationCap size={15} />
                    </span>
                    <span className="student-toggle__text">
                      <strong>Apply the 15% student discount</strong>
                      <small>A .ac.uk email verifies instantly. Otherwise bring your student ID.</small>
                    </span>
                  </label>
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <fieldset
                    className={`choice-fieldset${methodError ? ' choice-fieldset--error' : ''}`}
                    id="field-method"
                    tabIndex={-1}
                    aria-describedby={methodError ? 'field-method-error' : undefined}
                  >
                    <legend className="choice-fieldset__legend">Choose a handover method</legend>
                    <div className="method-choice-grid">
                      {catalog.methods.map((option) => {
                        const Icon = METHOD_ICONS[option.id] ?? MapPin;
                        const selected = form.method === option.id;
                        return (
                          <label key={option.id} className={`method-choice${selected ? ' is-selected' : ''}`}>
                            <input
                              type="radio"
                              name="method"
                              value={option.id}
                              checked={selected}
                              onChange={() => chooseMethod(option.id)}
                              className="repair-choice__input"
                            />
                            <span className="method-choice__icon">
                              <Icon size={21} aria-hidden="true" />
                            </span>
                            <span className="method-choice__body">
                              <strong>{option.name}</strong>
                              <small>{option.description}</small>
                            </span>
                            <span className="method-choice__tag">{option.tag}</span>
                          </label>
                        );
                      })}
                    </div>
                    {methodError ? (
                      <p id="field-method-error" className="field__error">
                        <CircleAlert size={16} aria-hidden="true" />
                        <span>{methodError}</span>
                      </p>
                    ) : null}
                  </fieldset>

                  <div
                    className={`availability${availability.loading ? ' is-loading' : ''}`}
                    aria-busy={availability.loading}
                  >
                    <div className="date-field" id="field-date" tabIndex={-1} aria-describedby={dateError ? 'field-date-error' : undefined}>
                      <div className="date-field__head">
                        <h3>Choose a date</h3>
                        {availability.data ? <span>{availability.data.label}</span> : null}
                      </div>

                      {availability.loading ? (
                        <div className="availability-loading" role="status">
                          <span className="skeleton-line skeleton-line--short" aria-hidden="true" />
                          <span className="skeleton-line" aria-hidden="true" />
                          <p>Loading available dates…</p>
                        </div>
                      ) : null}

                      {availability.error ? (
                        <div className="inline-alert inline-alert--error" role="alert">
                          <CircleAlert size={19} aria-hidden="true" />
                          <div>
                            <p>We could not load available times. Check your connection and try again.</p>
                            <button type="button" className="inline-alert__action" onClick={() => availability.retry()}>
                              <RefreshCw size={15} aria-hidden="true" />
                              Try again
                            </button>
                            <p className="inline-alert__small">
                              Still stuck? <a href="mailto:hello@relooptech.co.uk">Email the studio</a>.
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {!availability.loading && !availability.error && availability.data?.days.length === 0 ? (
                        <div className="inline-alert inline-alert--warning" role="status">
                          <CircleAlert size={19} aria-hidden="true" />
                          <div>
                            <p>No dates are open for this method right now.</p>
                            <p className="inline-alert__small">
                              <a href="mailto:hello@relooptech.co.uk">Email us</a> and we will find a way to help.
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {!availability.loading && !availability.error && availability.data && availability.data.days.length > 0 ? (
                        <div className="date-grid" role="group" aria-label="Available dates">
                          {availability.data.days.map((day) => {
                            const count = day.slots.filter((slot) => slot.available).length;
                            const selected = form.date === day.date;
                            return (
                              <button
                                key={day.date}
                                type="button"
                                className={`date-chip${selected ? ' is-selected' : ''}`}
                                aria-pressed={selected}
                                aria-label={`${formatWeekday(day.date)} ${formatDayMonth(day.date)} ${count > 0 ? `${count} ${count === 1 ? 'slot' : 'slots'}` : 'Full'}, ${formatDateLong(day.date)}`}
                                disabled={count === 0}
                                onClick={() => chooseDate(day.date)}
                              >
                                <span className="date-chip__weekday">{formatWeekday(day.date)}</span>{' '}
                                <span className="date-chip__date">{formatDayMonth(day.date)}</span>{' '}
                                <span className="date-chip__count">{count > 0 ? `${count} ${count === 1 ? 'slot' : 'slots'}` : 'Full'}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}

                      {dateError ? (
                        <p id="field-date-error" className="field__error">
                          <CircleAlert size={16} aria-hidden="true" />
                          <span>{dateError}</span>
                        </p>
                      ) : null}
                    </div>

                    <div className="slot-field" id="field-slot" tabIndex={-1} aria-describedby={slotError ? 'field-slot-error' : undefined}>
                      <div className="slot-field__head">
                        <h3>{form.method === 'postal' ? 'Postal date' : 'Choose a time'}</h3>
                        {form.date && form.method !== 'postal' ? (
                          <span>{availableCount} {availableCount === 1 ? 'time' : 'times'} left</span>
                        ) : null}
                      </div>

                      {!form.date ? (
                        <p className="slot-field__empty">Choose a date first, then pick a time.</p>
                      ) : null}

                      {form.date && form.method === 'postal' ? (
                        <div className="postal-choice">
                          <Truck size={20} aria-hidden="true" />
                          <div>
                            <strong>Tracked 48 postal repair</strong>
                            <p>We will send the studio address and a packing guide after you book.</p>
                          </div>
                        </div>
                      ) : null}

                      {form.date && form.method !== 'postal' && selectedDay ? (
                        <div className="slot-grid" role="group" aria-label="Available times">
                          {selectedDay.slots.map((slot) => (
                            <button
                              key={slot.time}
                              type="button"
                              className={`slot-button${form.slot === slot.time ? ' is-selected' : ''}`}
                              aria-pressed={form.slot === slot.time}
                              disabled={!slot.available}
                              onClick={() => chooseSlot(slot.time)}
                            >
                              <span>{slot.time}</span>
                              <small>{slot.available ? (slot.remaining === null ? 'Available' : `${slot.remaining} left`) : 'Full'}</small>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {slotError ? (
                        <p id="field-slot-error" className="field__error">
                          <CircleAlert size={16} aria-hidden="true" />
                          <span>{slotError}</span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <div className="field-row">
                    <TextField
                      id="field-firstName"
                      label="First name"
                      value={form.firstName}
                      onChange={(event) => updateField('firstName', event.target.value)}
                      error={errorFor('firstName')}
                      autoComplete="given-name"
                      required
                    />
                    <TextField
                      id="field-lastName"
                      label="Last name"
                      value={form.lastName}
                      onChange={(event) => updateField('lastName', event.target.value)}
                      error={errorFor('lastName')}
                      autoComplete="family-name"
                      required
                    />
                  </div>

                  <TextField
                    id="field-email"
                    label="Email address"
                    type="email"
                    inputMode="email"
                    value={form.email}
                    onChange={(event) => updateField('email', event.target.value)}
                    error={errorFor('email')}
                    hint={form.isStudent ? 'Use your university email (.ac.uk) to verify the discount instantly.' : 'We will send your booking reference here.'}
                    autoComplete="email"
                    required
                  />

                  <TextField
                    id="field-phone"
                    label="Phone number"
                    type="tel"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(event) => updateField('phone', event.target.value)}
                    error={errorFor('phone')}
                    hint="So we can reach you if the repair needs a decision."
                    autoComplete="tel"
                    required
                  />

                  {form.isStudent && form.email ? (
                    <p className={`student-verify student-verify--${studentStatus}`}>
                      <GraduationCap size={18} aria-hidden="true" />
                      <span>{studentStatusLabel(studentStatus)}</span>
                    </p>
                  ) : null}

                  <div className="field-row">
                    <SelectField
                      id="field-brand"
                      label="Device brand"
                      value={form.brand}
                      onChange={(event) => updateField('brand', event.target.value)}
                      error={errorFor('brand')}
                      autoComplete="off"
                      required
                    >
                      <option value="">Choose a brand</option>
                      {catalog.brands[repairCategory].map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </SelectField>

                    <TextField
                      id="field-model"
                      label="Model"
                      value={form.model}
                      onChange={(event) => updateField('model', event.target.value)}
                      error={errorFor('model')}
                      hint="For example, iPhone 13 or MacBook Air M1."
                      autoComplete="off"
                      required
                    />
                  </div>

                  <TextAreaField
                    id="field-notes"
                    label="Anything we should know?"
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    error={errorFor('notes')}
                    hint="Optional. Tell us about the fault, a password policy or accessibility needs."
                    rows={3}
                    maxLength={1000}
                    optional
                  />

                  {form.method === 'postal' ? (
                    <div className="postal-fields">
                      <h3>Where should we return it?</h3>
                      <TextField
                        id="field-addressLine"
                        label="Address"
                        value={form.addressLine}
                        onChange={(event) => updateField('addressLine', event.target.value)}
                        error={errorFor('addressLine')}
                        hint="Include your flat or room number if needed."
                        autoComplete="street-address"
                        required
                      />
                      <TextField
                        id="field-postcode"
                        label="Postcode"
                        value={form.postcode}
                        onChange={(event) => updateField('postcode', event.target.value)}
                        error={errorFor('postcode')}
                        autoComplete="postal-code"
                        required
                      />
                    </div>
                  ) : null}

                  <div className={`check-field${errorFor('termsAccepted') ? ' check-field--error' : ''}`}>
                    <input
                      id="field-termsAccepted"
                      type="checkbox"
                      checked={form.termsAccepted}
                      onChange={(event) => updateField('termsAccepted', event.target.checked)}
                      aria-invalid={errorFor('termsAccepted') ? true : undefined}
                      aria-describedby={errorFor('termsAccepted') ? 'field-termsAccepted-error' : undefined}
                      required
                    />
                    <label htmlFor="field-termsAccepted">
                      I understand the price is confirmed after assessment, and I agree to the planned repair terms.
                    </label>
                  </div>
                  {errorFor('termsAccepted') ? (
                    <p id="field-termsAccepted-error" className="field__error">
                      <CircleAlert size={16} aria-hidden="true" />
                      <span>{errorFor('termsAccepted')}</span>
                    </p>
                  ) : null}
                  <p className="terms-note">
                    <Link to="/how-it-works#warranty">Read the planned warranty terms</Link>.
                  </p>
                </>
              ) : null}

              {step === 3 && repair && quote ? (
                <div className="review-stack">
                  <section className="review-card" aria-labelledby="review-repair">
                    <div className="review-card__head">
                      <h3 id="review-repair">Repair &amp; student status</h3>
                      <button type="button" className="text-button" onClick={() => setStep(0)}>
                        Edit
                        <span className="visually-hidden"> repair and student status</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Repair</dt>
                        <dd>{repair.name} <span className="muted">· {repair.duration}</span></dd>
                      </div>
                      <div>
                        <dt>Device</dt>
                        <dd>{form.brand} {form.model}</dd>
                      </div>
                      <div>
                        <dt>Student discount</dt>
                        <dd>{studentStatusLabel(studentStatus)}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="review-card" aria-labelledby="review-handover">
                    <div className="review-card__head">
                      <h3 id="review-handover">Handover</h3>
                      <button type="button" className="text-button" onClick={() => setStep(1)}>
                        Edit
                        <span className="visually-hidden"> handover details</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Method</dt>
                        <dd>{method?.name ?? form.method}</dd>
                      </div>
                      <div>
                        <dt>{form.method === 'postal' ? 'Postal date' : 'When'}</dt>
                        <dd>
                          {formatDateLong(form.date)}
                          {form.method !== 'postal' ? ` at ${form.slot}` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt>Next step</dt>
                        <dd>{method?.nextStep}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="review-card" aria-labelledby="review-details">
                    <div className="review-card__head">
                      <h3 id="review-details">Your details</h3>
                      <button type="button" className="text-button" onClick={() => setStep(2)}>
                        Edit
                        <span className="visually-hidden"> contact and device details</span>
                      </button>
                    </div>
                    <dl className="review-list">
                      <div>
                        <dt>Name</dt>
                        <dd>{form.firstName} {form.lastName}</dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{form.email}</dd>
                      </div>
                      <div>
                        <dt>Phone</dt>
                        <dd>{form.phone}</dd>
                      </div>
                      {form.method === 'postal' ? (
                        <div>
                          <dt>Return address</dt>
                          <dd>{form.addressLine}, {form.postcode}</dd>
                        </div>
                      ) : null}
                      {form.notes ? (
                        <div>
                          <dt>Notes</dt>
                          <dd>{form.notes}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </section>

                  <section className="review-card review-card--price" aria-labelledby="review-price">
                    <h3 id="review-price">Your price</h3>
                    <dl className="review-price">
                      <div>
                        <dt>Standard from-price</dt>
                        <dd>{formatCurrency(quote.basePence)}</dd>
                      </div>
                      {quote.discountPence > 0 ? (
                        <div>
                          <dt>Student discount ({quote.discountPercent}%)</dt>
                          <dd>−{formatCurrency(quote.discountPence)}</dd>
                        </div>
                      ) : null}
                      <div className="review-price__total">
                        <dt>Total from-price</dt>
                        <dd>{formatCurrency(quote.totalPence)}</dd>
                      </div>
                    </dl>
                    <p className="review-card__note">
                      No payment is taken on this website. The exact quote is confirmed after assessment and before any work starts.
                    </p>
                  </section>

                  <RepairOrReplaceAdvice
                    repairId={repair.id}
                    isStudent={form.isStudent}
                    device={{ brand: form.brand, model: form.model }}
                    variant="review"
                  />
                </div>
              ) : null}

              {step === 3 && !repair ? (
                <div className="inline-alert inline-alert--error" role="alert">
                  <CircleAlert size={19} aria-hidden="true" />
                  <div>
                    <p>Your repair selection is missing. Go back and choose a repair.</p>
                    <button type="button" className="inline-alert__action" onClick={() => setStep(0)}>
                      Choose a repair
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="booking-nav">
              {step > 0 ? (
                <button type="button" className="btn btn--outline" onClick={goBack}>
                  <ArrowLeft size={18} aria-hidden="true" />
                  Back
                </button>
              ) : (
                <Link to="/services" className="btn btn--ghost">
                  See all prices
                </Link>
              )}
              <button type="submit" className="btn btn--primary" disabled={submitting}>
                {step === 3 ? (submitting ? 'Confirming booking…' : 'Confirm booking') : 'Continue'}
                {step === 3 ? <Check size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </div>
          </form>

          <aside className="booking-summary" aria-label="Booking summary">
            <div className="booking-summary__head">
              <p className="booking-summary__kicker">Your repair</p>
              <span className="booking-summary__badge">Live quote</span>
            </div>

            {repair && quote ? (
              <>
                <div className="booking-summary__repair">
                  <span className="booking-summary__icon">
                    <RepairIcon repairId={repair.id} size={22} />
                  </span>
                  <div>
                    <strong>{repair.name}</strong>
                    <small>{repair.category === 'phone' ? 'Phone' : 'Laptop'} · {repair.duration}</small>
                  </div>
                </div>

                <dl className="booking-summary__list">
                  <div>
                    <dt>Student discount</dt>
                    <dd>{form.isStudent ? `${catalog.discountPercent}% off` : 'Not applied'}</dd>
                  </div>
                  <div>
                    <dt>Handover</dt>
                    <dd>{method?.shortName ?? 'Choose a method'}</dd>
                  </div>
                  <div>
                    <dt>Date</dt>
                    <dd>{form.date ? formatDateLong(form.date) : 'Choose a date'}</dd>
                  </div>
                  <div>
                    <dt>Time</dt>
                    <dd>{form.slot || (form.method === 'postal' ? 'Choose a postal date' : 'Choose a time')}</dd>
                  </div>
                </dl>

                <div className="booking-summary__total">
                  <span>{form.isStudent ? 'Student total' : 'Estimated total'}</span>
                  <strong>{formatCurrency(quote.totalPence)}</strong>
                </div>
                {form.isStudent ? (
                  <p className="booking-summary__saving">You save {formatCurrency(quote.discountPence)}</p>
                ) : null}

                <RepairOrReplaceAdvice
                  repairId={repair.id}
                  isStudent={form.isStudent}
                  device={{ brand: form.brand, model: form.model }}
                  variant="summary"
                />
              </>
            ) : (
              <div className="booking-summary__empty">
                <p>Choose a repair and your live quote will appear here.</p>
              </div>
            )}

            <div className="booking-summary__assurances">
              <p>
                <Check size={15} aria-hidden="true" />
                6-month parts &amp; labour warranty
              </p>
              <p>
                <Check size={15} aria-hidden="true" />
                Final quote confirmed before work
              </p>
              <p>
                <Check size={15} aria-hidden="true" />
                Old parts sent to WEEE recycling
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

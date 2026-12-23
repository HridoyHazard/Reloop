import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CircleAlert,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { lookupSchema } from '../../shared/validation.js';
import type { Booking, FieldError } from '../types';
import { cancelBooking, lookupBooking } from '../lib/api';
import { saveLastBooking } from '../lib/session';
import { formatDateLong, formatGBP, toFieldErrors } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import { ErrorSummary } from '../components/ErrorSummary';
import { TextField } from '../components/Field';
import { BookingDetails } from '../components/BookingDetails';

export function ManageBookingPage() {
  usePageTitle('Manage booking — ReLoop Tech');
  const [searchParams] = useSearchParams();
  const [reference, setReference] = useState(searchParams.get('reference') ?? '');
  const [email, setEmail] = useState('');
  const [emailUsed, setEmailUsed] = useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cancelState, setCancelState] = useState<'idle' | 'confirm' | 'cancelling'>('idle');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (booking) {
      resultHeadingRef.current?.focus();
    }
  }, [booking]);

  function resetLookup() {
    setBooking(null);
    setErrors([]);
    setLookupError(null);
    setCancelState('idle');
    setCancelError(null);
  }

  async function handleLookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = lookupSchema.safeParse({ reference, email });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error.issues));
      setLookupError(null);
      return;
    }

    setErrors([]);
    setLookupError(null);
    setCancelError(null);
    setCancelState('idle');
    setLoading(true);

    try {
      const found = await lookupBooking(parsed.data.reference, parsed.data.email);
      setBooking(found);
      setEmailUsed(parsed.data.email.trim().toLowerCase());
    } catch (error) {
      setBooking(null);
      setLookupError(error instanceof Error ? error.message : "We couldn't find that booking. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (!booking) return;
    setCancelState('cancelling');
    setCancelError(null);
    try {
      const updated = await cancelBooking(booking.reference, emailUsed);
      setBooking(updated);
      saveLastBooking(updated);
      setCancelState('idle');
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : 'The booking could not be cancelled. Please try again.');
      setCancelState('idle');
    }
  }

  const isCancelled = booking?.status === 'cancelled';

  return (
    <section className="manage-page">
      <div className="container">
        <div className="manage-head">
          <p className="eyebrow">Manage booking</p>
          <h1>Your repair, in your hands.</h1>
          <p>Check the details or cancel a slot using the reference and email from your booking.</p>
        </div>

        {!booking ? (
          <div className="manage-layout">
            <form className="lookup-card" onSubmit={handleLookup} noValidate aria-busy={loading}>
              <div className="lookup-card__head">
                <span className="lookup-card__icon">
                  <Search size={22} aria-hidden="true" />
                </span>
                <div>
                  <h2>Find your booking</h2>
                  <p>Both details need to match the booking exactly.</p>
                </div>
              </div>

              <ErrorSummary errors={errors} title="Check your booking details" />

              {lookupError ? (
                <div className="inline-alert inline-alert--error" role="alert">
                  <CircleAlert size={20} aria-hidden="true" />
                  <div>
                    <p>{lookupError}</p>
                    <p className="inline-alert__small">
                      Check the reference and email, or <a href="mailto:hello@relooptech.co.uk">email the studio</a>.
                    </p>
                  </div>
                </div>
              ) : null}

              <TextField
                id="field-reference"
                label="Booking reference"
                value={reference}
                onChange={(event) => {
                  setReference(event.target.value);
                  setErrors((previous) => previous.filter((error) => error.field !== 'reference'));
                }}
                error={errors.find((error) => error.field === 'reference')?.message}
                hint="It looks like RL-AB12CD34 and is on your confirmation screen."
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
              />

              <TextField
                id="field-email"
                label="Email you booked with"
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setErrors((previous) => previous.filter((error) => error.field !== 'email'));
                }}
                error={errors.find((error) => error.field === 'email')?.message}
                autoComplete="email"
                required
              />

              <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
                {loading ? 'Looking up…' : 'Find my booking'}
                {!loading ? <ArrowRight size={18} aria-hidden="true" /> : <RefreshCw size={17} className="spin" aria-hidden="true" />}
              </button>

              <p className="lookup-card__footnote">
                No reference? <a href="mailto:hello@relooptech.co.uk">Email the studio</a> and we will help you find it.
              </p>
            </form>

            <aside className="manage-aside">
              <div className="manage-aside__card">
                <span className="manage-aside__icon">
                  <ShieldCheck size={22} aria-hidden="true" />
                </span>
                <h2>What you can do here</h2>
                <ul className="check-list">
                  <li>
                    <ShieldCheck size={17} aria-hidden="true" />
                    Check the repair, price and handover details
                  </li>
                  <li>
                    <CircleAlert size={17} aria-hidden="true" />
                    Cancel a slot and free it for someone else
                  </li>
                  <li>
                    <Mail size={17} aria-hidden="true" />
                    See whether your student discount needs ID
                  </li>
                </ul>
              </div>
              <div className="manage-aside__card manage-aside__card--soft">
                <h2>Need to change the time?</h2>
                <p>Cancel the booking here, then choose a new slot. The old slot is released straight away.</p>
                <Link to="/book" className="text-link">
                  Start a new booking
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </aside>
          </div>
        ) : (
          <div className="manage-result">
            <div className="manage-result__head">
              <div>
                <span className={`status-pill ${isCancelled ? 'status-pill--cancelled' : 'status-pill--confirmed'}`}>
                  {isCancelled ? <XCircle size={16} aria-hidden="true" /> : <ShieldCheck size={16} aria-hidden="true" />}
                  {isCancelled ? 'Cancelled' : 'Confirmed'}
                </span>
                <h2 ref={resultHeadingRef} tabIndex={-1}>
                  {booking.repairName}
                </h2>
                <p>
                  Reference <strong>{booking.reference}</strong> · {formatDateLong(booking.date)}
                </p>
              </div>
              <button type="button" className="text-button" onClick={resetLookup}>
                Look up another booking
              </button>
            </div>

            {cancelError ? (
              <div className="inline-alert inline-alert--error" role="alert">
                <CircleAlert size={20} aria-hidden="true" />
                <div>
                  <p>{cancelError}</p>
                  <p className="inline-alert__small">Your booking has not been changed. You can try again below.</p>
                </div>
              </div>
            ) : null}

            <div className="manage-result__layout">
              <div className="manage-result__details">
                <BookingDetails booking={booking} />
              </div>

              <aside className="manage-actions">
                <div className="manage-actions__card">
                  <span className="manage-actions__kicker">Your slot</span>
                  <p className="manage-actions__date">{formatDateLong(booking.date)}</p>
                  <p className="manage-actions__method">
                    {booking.methodLabel}
                    {booking.method !== 'postal' ? ` · ${booking.slot}` : ''}
                  </p>
                  <p className="manage-actions__price">{formatGBP(booking.quote.totalPence)}</p>
                </div>

                {!isCancelled ? (
                  <div className="cancel-card">
                    {cancelState === 'confirm' || cancelState === 'cancelling' ? (
                      <div role="group" aria-labelledby="cancel-heading">
                        <h2 id="cancel-heading">Cancel this booking?</h2>
                        <p>
                          This releases your slot immediately. To change the time, cancel here and make a new booking.
                        </p>
                        <div className="cancel-card__actions">
                          <button
                            type="button"
                            className="btn btn--danger"
                            onClick={() => void handleCancel()}
                            disabled={cancelState === 'cancelling'}
                          >
                            {cancelState === 'cancelling' ? 'Cancelling…' : 'Yes, cancel booking'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--outline"
                            onClick={() => setCancelState('idle')}
                            disabled={cancelState === 'cancelling'}
                          >
                            Keep booking
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h2>Need to change plans?</h2>
                        <p>You can cancel this booking and free the slot. This cannot be undone, but you can rebook.</p>
                        <button
                          type="button"
                          className="btn btn--danger-outline"
                          onClick={() => setCancelState('confirm')}
                        >
                          Cancel this booking
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="cancelled-card" role="status">
                    <XCircle size={26} aria-hidden="true" />
                    <h2>This booking is cancelled.</h2>
                    <p>The slot has been released. You can book a new repair whenever you are ready.</p>
                    <Link to="/book" className="btn btn--primary btn--block">
                      Book a new repair
                      <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  </div>
                )}

                <div className="manage-actions__help">
                  <Mail size={18} aria-hidden="true" />
                  <p>
                    Something wrong? <a href="mailto:hello@relooptech.co.uk">Email the studio</a> with your reference.
                  </p>
                </div>
              </aside>
            </div>
          </div>
        )}

        <p className="prototype-note">
          Prototype note: bookings are stored on the demo server. This page can only look up bookings made through this
          website.
        </p>
      </div>
    </section>
  );
}

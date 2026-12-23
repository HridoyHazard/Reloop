import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Copy,
  Mail,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type { Booking } from '../types';
import { readLastBooking } from '../lib/session';
import { formatDateLong, formatGBP, formatMethodWhen, studentStatusLabel } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import { BookingDetails } from '../components/BookingDetails';

interface ConfirmationState {
  booking?: Booking;
}

export function BookingConfirmedPage() {
  const { reference = '' } = useParams();
  const location = useLocation();
  const stateBooking = (location.state as ConfirmationState | null)?.booking;
  const booking = stateBooking?.reference === reference ? stateBooking : readLastBooking(reference);
  const hasBooking = Boolean(booking);
  usePageTitle(booking ? `Booking ${booking.reference} — ReLoop Tech` : 'Booking — ReLoop Tech');

  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Land focus on the confirmation outcome after the booking redirect so
  // screen-reader and keyboard users are not left at the top of the document.
  useEffect(() => {
    if (hasBooking) headingRef.current?.focus({ preventScroll: true });
  }, [hasBooking, reference]);

  async function copyReference() {
    if (!booking) return;
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(booking.reference);
      setCopied(true);
      timerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyError(true);
    }
  }

  if (!booking) {
    return (
      <section className="section section--cream">
        <div className="container state-page">
          <div className="state-card">
            <span className="state-card__icon state-card__icon--warning">
              <CircleAlert size={28} aria-hidden="true" />
            </span>
            <p className="eyebrow">Booking reference {reference}</p>
            <h1>We can&apos;t show that booking here.</h1>
            <p>
              This page only remembers bookings made in the current browser session. Your booking is still saved on the
              server. Look it up with your reference and the email you booked with.
            </p>
            <div className="state-card__actions">
              <Link to={`/manage?reference=${encodeURIComponent(reference)}`} className="btn btn--primary">
                Find my booking
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/" className="btn btn--outline">
                Back home
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const isCancelled = booking.status === 'cancelled';
  const firstName = booking.customer.firstName;
  const needsStudentId = booking.studentDiscountStatus === 'pending-id-check';
  const isPostal = booking.method === 'postal';

  return (
    <section className="confirmation-page">
      <div className="container">
        <div className={`confirmation-hero${isCancelled ? ' confirmation-hero--cancelled' : ''}`}>
          <div className="confirmation-hero__copy">
            <span className={`status-pill ${isCancelled ? 'status-pill--cancelled' : 'status-pill--confirmed'}`}>
              {isCancelled ? <CircleAlert size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
              {isCancelled ? 'Booking cancelled' : 'Booking confirmed'}
            </span>
            <h1 ref={headingRef} tabIndex={-1}>
              {isCancelled ? 'This booking has been cancelled.' : `You're booked in, ${firstName}.`}
            </h1>
            <p>
              {isCancelled
                ? 'The slot has been released. You can book a new repair whenever you are ready.'
                : 'Keep your reference safe. It is how you find, check or cancel this booking later.'}
            </p>

            <div className="reference-box">
              <span className="reference-box__label">Your booking reference</span>
              <strong>{booking.reference}</strong>
              <button type="button" className="reference-box__copy" onClick={() => void copyReference()}>
                {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <span className="visually-hidden" role="status" aria-live="polite">
                {copied ? 'Booking reference copied to the clipboard.' : ''}
              </span>
            </div>
            {copyError ? (
              <p className="reference-box__error" role="alert">
                Copying is not available in this browser. Select the reference above to copy it.
              </p>
            ) : null}

            <div className="confirmation-hero__actions">
              <Link to={`/manage?reference=${encodeURIComponent(booking.reference)}`} className="btn btn--dark">
                Manage this booking
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/book" className="btn btn--outline">
                Book another repair
              </Link>
            </div>
          </div>

          <div className="confirmation-ticket" aria-label="Booking ticket summary">
            <div className="confirmation-ticket__top">
              <span>ReLoop repair ticket</span>
              <span className={`status-pill ${isCancelled ? 'status-pill--cancelled' : 'status-pill--confirmed'}`}>
                {isCancelled ? 'Cancelled' : 'Confirmed'}
              </span>
            </div>
            <p className="confirmation-ticket__repair">{booking.repairName}</p>
            <p className="confirmation-ticket__device">
              {booking.device.brand} {booking.device.model}
            </p>
            <div className="confirmation-ticket__perforation" aria-hidden="true" />
            <dl className="confirmation-ticket__list">
              <div>
                <dt>
                  <CalendarDays size={16} aria-hidden="true" />
                  When
                </dt>
                <dd>{formatMethodWhen(booking.method, booking.date, booking.slot)}</dd>
              </div>
              <div>
                <dt>
                  <MapPin size={16} aria-hidden="true" />
                  Where
                </dt>
                <dd>{booking.methodLabel}</dd>
              </div>
              <div>
                <dt>
                  <ShieldCheck size={16} aria-hidden="true" />
                  Cover
                </dt>
                <dd>6-month parts &amp; labour warranty</dd>
              </div>
            </dl>
            <div className="confirmation-ticket__total">
              <span>{booking.quote.discountPence > 0 ? 'Student total' : 'Total from-price'}</span>
              <strong>{formatGBP(booking.quote.totalPence)}</strong>
            </div>
          </div>
        </div>

        <div className="confirmation-layout">
          <div className="confirmation-main">
            <BookingDetails booking={booking} />
            {needsStudentId ? (
              <div className="student-callout" role="note">
                <GraduationCapIcon />
                <div>
                  <strong>Bring your student ID</strong>
                  <p>
                    Your 15% discount is reserved but not yet verified. Bring your student ID to handover so we can
                    keep the discount on your booking.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <aside className="confirmation-aside">
            <div className="next-steps-card">
              <h2>What happens next</h2>
              <ol className="next-steps">
                {isPostal ? (
                  <>
                    <li>
                      <span>1</span>
                      <p>We send the studio address and a packing guide to {booking.customer.email}.</p>
                    </li>
                    <li>
                      <span>2</span>
                      <p>Post your device with a tracked service on {formatDateLong(booking.date)}.</p>
                    </li>
                    <li>
                      <span>3</span>
                      <p>We confirm the quote when it arrives, then repair and return it with tracking.</p>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <span>1</span>
                      <p>Arrive about five minutes before your slot at {booking.methodLabel}.</p>
                    </li>
                    <li>
                      <span>2</span>
                      <p>We assess the device and confirm the exact quote before any work.</p>
                    </li>
                    <li>
                      <span>3</span>
                      <p>Once you approve, we repair, test and explain the warranty.</p>
                    </li>
                  </>
                )}
              </ol>
              <p className="next-steps-card__note">
                Back up anything important before handover. No repair can guarantee data preservation.
              </p>
            </div>

            <div className="contact-card">
              <Mail size={20} aria-hidden="true" />
              <div>
                <h2>Need to ask something?</h2>
                <p>Email <a href="mailto:hello@relooptech.co.uk">hello@relooptech.co.uk</a> with your reference.</p>
              </div>
            </div>
          </aside>
        </div>

        <p className="prototype-note">
          Prototype note: this booking is saved on the demo server. No payment is taken and no confirmation email is
          sent. {studentStatusLabel(booking.studentDiscountStatus)}.
        </p>
      </div>
    </section>
  );
}

function GraduationCapIcon() {
  return (
    <span className="student-callout__icon" aria-hidden="true">
      <ShieldCheck size={22} />
    </span>
  );
}

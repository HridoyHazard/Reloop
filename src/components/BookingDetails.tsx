import type { Booking } from '../types';
import { getMethodById } from '../data/catalog';
import { formatDateLong, formatGBP, studentStatusLabel } from '../lib/format';

interface BookingDetailsProps {
  booking: Booking;
}

export function BookingDetails({ booking }: BookingDetailsProps) {
  const method = getMethodById(booking.method);
  const isPostal = booking.method === 'postal';
  const customerName = `${booking.customer.firstName} ${booking.customer.lastName}`.trim();
  const hasDiscount = booking.quote.discountPence > 0;

  return (
    <div className="booking-details">
      <section className="booking-details__group" aria-labelledby="details-repair">
        <h2 id="details-repair">Repair</h2>
        <dl className="detail-list">
          <div>
            <dt>Service</dt>
            <dd>{booking.repairName}</dd>
          </div>
          <div>
            <dt>Typical time</dt>
            <dd>{booking.duration}</dd>
          </div>
          <div>
            <dt>Device</dt>
            <dd>
              {booking.device.brand} {booking.device.model}
            </dd>
          </div>
          {booking.device.notes ? (
            <div>
              <dt>Your notes</dt>
              <dd>{booking.device.notes}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="booking-details__group" aria-labelledby="details-handover">
        <h2 id="details-handover">Handover</h2>
        <dl className="detail-list">
          <div>
            <dt>Method</dt>
            <dd>{booking.methodLabel}</dd>
          </div>
          <div>
            <dt>{isPostal ? 'Postal date' : 'When'}</dt>
            <dd>
              {formatDateLong(booking.date)}
              {!isPostal ? ` at ${booking.slot}` : ''}
            </dd>
          </div>
          {isPostal && booking.address ? (
            <div>
              <dt>Return address</dt>
              <dd>
                {booking.address.addressLine}
                <br />
                {booking.address.postcode}
              </dd>
            </div>
          ) : null}
          {method ? (
            <div>
              <dt>Next step</dt>
              <dd>{method.nextStep}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="booking-details__group" aria-labelledby="details-contact">
        <h2 id="details-contact">Contact</h2>
        <dl className="detail-list">
          <div>
            <dt>Name</dt>
            <dd>{customerName}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{booking.customer.email}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{booking.customer.phone}</dd>
          </div>
        </dl>
      </section>

      <section className="booking-details__group" aria-labelledby="details-price">
        <h2 id="details-price">Price</h2>
        <dl className="detail-list detail-list--price">
          <div>
            <dt>Standard from-price</dt>
            <dd>{formatGBP(booking.quote.basePence)}</dd>
          </div>
          {hasDiscount ? (
            <div className="detail-list__discount">
              <dt>Student discount ({booking.quote.discountPercent}%)</dt>
              <dd>−{formatGBP(booking.quote.discountPence)}</dd>
            </div>
          ) : null}
          <div className="detail-list__total">
            <dt>{hasDiscount ? 'Your student total' : 'Your total'}</dt>
            <dd>{formatGBP(booking.quote.totalPence)}</dd>
          </div>
        </dl>
        <p className={`student-note student-note--${booking.studentDiscountStatus}`}>
          {studentStatusLabel(booking.studentDiscountStatus)}
          {booking.studentDiscountStatus === 'pending-id-check'
            ? '. Bring it to handover so the discount is not removed.'
            : '.'}
        </p>
        <p className="detail-list__fineprint">
          From-price confirmed after assessment. The final quote is agreed before any repair work starts.
        </p>
      </section>
    </div>
  );
}

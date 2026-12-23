import type { Booking } from '../types';

const keyFor = (reference: string) => `reloop:booking:${reference}`;

export function saveLastBooking(booking: Booking): void {
  try {
    sessionStorage.setItem(keyFor(booking.reference), JSON.stringify(booking));
  } catch {
    // Session storage may be unavailable in private modes; the route state still works.
  }
}

export function readLastBooking(reference: string): Booking | null {
  try {
    const raw = sessionStorage.getItem(keyFor(reference));
    if (!raw) return null;
    const booking = JSON.parse(raw) as Booking;
    return booking.reference === reference ? booking : null;
  } catch {
    return null;
  }
}

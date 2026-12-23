import type { Booking, FieldError, MethodId, StudentDiscountStatus } from '../types';
import { isStudentEmail } from '../../shared/pricing.js';

export const formatGBP = (pence: number): string => {
  const hasPence = pence % 100 !== 0;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: hasPence ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(pence / 100);
};

function parseDateOnly(dateString: string): Date {
  return new Date(`${dateString}T12:00:00.000Z`);
}

export function formatDateShort(dateString: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(parseDateOnly(dateString))
    .replace(/,/g, '');
}

export function formatDateLong(dateString: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseDateOnly(dateString));
}

export function formatDateShortYear(dateString: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(parseDateOnly(dateString))
    .replace(/,/g, '');
}

export function formatWeekday(dateString: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(parseDateOnly(dateString));
}

export function formatDayMonth(dateString: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(parseDateOnly(dateString))
    .replace(/,/g, '');
}

export function formatCreatedAt(isoString: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoString));
}

export function formatMethodWhen(method: MethodId, dateString: string, slot: string): string {
  if (method === 'postal') {
    return `Post on ${formatDateLong(dateString)}`;
  }
  return `${formatDateLong(dateString)} at ${slot}`;
}

export function getStudentDiscountStatus(isStudent: boolean, email: string): StudentDiscountStatus {
  if (!isStudent) return 'not-student';
  return isStudentEmail(email) ? 'verified' : 'pending-id-check';
}

export function studentStatusLabel(status: StudentDiscountStatus): string {
  switch (status) {
    case 'verified':
      return 'Student discount verified with your university email';
    case 'pending-id-check':
      return 'Student discount applied — bring your student ID to collect';
    default:
      return 'No student discount applied';
  }
}

const FIELD_IDS: Record<string, string> = {
  firstName: 'field-firstName',
  lastName: 'field-lastName',
  email: 'field-email',
  phone: 'field-phone',
  brand: 'field-brand',
  model: 'field-model',
  notes: 'field-notes',
  addressLine: 'field-addressLine',
  postcode: 'field-postcode',
  termsAccepted: 'field-termsAccepted',
};

export function fieldIdFor(field: string): string {
  return FIELD_IDS[field] ?? `field-${field}`;
}

export function toFieldErrors(
  issues: Array<{ path: Array<string | number>; message: string }>,
): FieldError[] {
  const seen = new Set<string>();
  const errors: FieldError[] = [];

  for (const issue of issues) {
    const field = issue.path.length > 0 ? String(issue.path[0]) : 'form';
    if (seen.has(field)) continue;
    seen.add(field);
    errors.push({
      field,
      message: issue.message,
      targetId: fieldIdFor(field),
    });
  }
  return errors;
}

export function bookingDisplayName(booking: Booking): string {
  return `${booking.customer.firstName} ${booking.customer.lastName}`.trim();
}

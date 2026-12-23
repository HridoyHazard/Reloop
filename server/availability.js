const LONDON_TIME_ZONE = 'Europe/London';
const DAY_MS = 86_400_000;

export const METHOD_RULES = {
  studio: {
    days: [1, 2, 3, 4, 5, 6],
    slots: ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30'],
    capacity: 2,
    horizonDays: 21,
    skipNearPastSlots: true,
  },
  popup: {
    days: [3],
    slots: ['11:00', '12:00', '13:00', '14:00'],
    capacity: 3,
    horizonDays: 28,
    skipNearPastSlots: true,
  },
  postal: {
    days: [1, 2, 3, 4, 5],
    slots: ['Tracked 48'],
    capacity: null,
    horizonDays: 14,
    skipNearPastSlots: false,
  },
};

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: LONDON_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: LONDON_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Returns the London local date and minute-of-day for an instant. */
export function londonNow(now = new Date()) {
  const dateParts = Object.fromEntries(dateFormatter.formatToParts(now).map((part) => [part.type, part.value]));
  const timeParts = Object.fromEntries(timeFormatter.formatToParts(now).map((part) => [part.type, part.value]));
  return {
    date: `${dateParts.year}-${dateParts.month}-${dateParts.day}`,
    minutes: Number(timeParts.hour) * 60 + Number(timeParts.minute),
  };
}

function parseDate(dateString) {
  return new Date(`${dateString}T12:00:00.000Z`);
}

function addDays(dateString, offset) {
  const date = parseDate(dateString);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function dayOfWeek(dateString) {
  return parseDate(dateString).getUTCDay();
}

function differenceInDays(fromDate, toDate) {
  return Math.round((parseDate(toDate).getTime() - parseDate(fromDate).getTime()) / DAY_MS);
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function activeBookings(bookings) {
  return bookings.filter((booking) => booking.status !== 'cancelled');
}

function countSlotBookings(bookings, method, date, slot) {
  return activeBookings(bookings).filter(
    (booking) => booking.method === method && booking.date === date && booking.slot === slot,
  ).length;
}

export function getMethodLabel(method, catalog) {
  return catalog.methods.find((entry) => entry.id === method)?.name ?? method;
}

export function getAvailability({ method, bookings, now = new Date(), catalog }) {
  const rule = METHOD_RULES[method];
  if (!rule) return null;

  const today = londonNow(now);
  const days = [];

  for (let offset = 0; offset <= rule.horizonDays; offset += 1) {
    const date = addDays(today.date, offset);
    const weekday = dayOfWeek(date);
    if (!rule.days.includes(weekday)) continue;

    const slots = [];
    for (const time of rule.slots) {
      if (offset === 0 && rule.skipNearPastSlots && timeToMinutes(time) <= today.minutes + 60) {
        continue;
      }

      const used = countSlotBookings(bookings, method, date, time);
      const remaining = rule.capacity === null ? null : Math.max(0, rule.capacity - used);
      slots.push({
        time,
        available: remaining === null ? true : remaining > 0,
        remaining,
      });
    }

    if (slots.length > 0) {
      days.push({ date, dayOfWeek: weekday, slots });
    }
  }

  return {
    method,
    label: getMethodLabel(method, catalog),
    days,
  };
}

export function validateBookingSlot({ method, date, slot, bookings, now = new Date() }) {
  const rule = METHOD_RULES[method];
  if (!rule) {
    return { ok: false, status: 400, code: 'invalid_method', message: 'Choose a valid handover method.' };
  }

  const parsed = parseDate(date);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return { ok: false, status: 422, code: 'slot_unavailable', message: 'Choose a valid date.' };
  }

  const today = londonNow(now);
  const offset = differenceInDays(today.date, date);

  if (offset < 0 || offset > rule.horizonDays) {
    return {
      ok: false,
      status: 422,
      code: 'slot_unavailable',
      message: 'That date is outside the booking window. Choose another date.',
    };
  }

  if (!rule.days.includes(dayOfWeek(date))) {
    return {
      ok: false,
      status: 422,
      code: 'slot_unavailable',
      message: 'We are not open for that handover method on this date. Choose another date.',
    };
  }

  if (!rule.slots.includes(slot)) {
    return {
      ok: false,
      status: 422,
      code: 'slot_unavailable',
      message: 'Choose a valid time slot for this handover method.',
    };
  }

  if (offset === 0 && rule.skipNearPastSlots && timeToMinutes(slot) <= today.minutes + 60) {
    return {
      ok: false,
      status: 422,
      code: 'slot_unavailable',
      message: 'That time has just passed. Choose a later slot.',
    };
  }

  if (rule.capacity !== null && countSlotBookings(bookings, method, date, slot) >= rule.capacity) {
    return {
      ok: false,
      status: 409,
      code: 'slot_unavailable',
      message: 'That slot has just filled up. Choose another time.',
    };
  }

  return { ok: true };
}

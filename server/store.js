import fs from 'node:fs';
import path from 'node:path';

/**
 * Tiny JSON-file store for prototype bookings. Reads once at startup and writes
 * synchronously after each mutation so concurrent requests cannot interleave a
 * partial write in the single Node process.
 */
export function createStore(filePath) {
  let bookings = [];

  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    bookings = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(bookings)) {
      throw new Error(`Booking store at ${filePath} must contain a JSON array`);
    }
  } else {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, '[]', 'utf8');
  }

  function persist() {
    // Write to a sibling temp file and atomically replace the live store, so a
    // crash mid-write cannot leave a truncated bookings file on disk.
    const tempPath = `${filePath}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tempPath, `${JSON.stringify(bookings, null, 2)}\n`, 'utf8');
      fs.renameSync(tempPath, filePath);
    } finally {
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // Best-effort cleanup of a failed atomic write.
        }
      }
    }
  }

  return {
    list() {
      return bookings;
    },
    find(reference) {
      return bookings.find((booking) => booking.reference === reference) ?? null;
    },
    add(booking) {
      bookings.push(booking);
      persist();
      return booking;
    },
    update(reference, patch) {
      const index = bookings.findIndex((booking) => booking.reference === reference);
      if (index === -1) return null;
      bookings[index] = { ...bookings[index], ...patch };
      persist();
      return bookings[index];
    },
  };
}

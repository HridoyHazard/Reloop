import { imageSize } from 'image-size';

/**
 * Copy for every way an upload can fail inspection. Kept beside the sniffer so
 * routes, the service and tests all speak about rejected files the same way.
 */
export const SNIFF_MESSAGES = Object.freeze({
  empty: 'That file is empty. Choose a real photo of the part.',
  svg: 'SVG files are not accepted. Upload a real JPEG, PNG or WebP photo.',
  gif: 'GIF files are not accepted. Upload a real JPEG, PNG or WebP photo.',
  heic: 'HEIC photos are not accepted. Convert the photo to JPEG, PNG or WebP and try again.',
  truncated: 'That photo looks incomplete or damaged. Choose the original file and try again.',
  unsupported: 'That file is not a JPEG, PNG or WebP photo. Upload an original photo of the part.',
});

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_EOI = Buffer.from([0xff, 0xd9]);
const PNG_IEND = Buffer.from('IEND', 'latin1');
const HEIF_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

const ALLOWED = Object.freeze({
  jpeg: { mime: 'image/jpeg', ext: 'jpg', sizeType: 'jpg' },
  png: { mime: 'image/png', ext: 'png', sizeType: 'png' },
  webp: { mime: 'image/webp', ext: 'webp', sizeType: 'webp' },
});

function failure(reason) {
  return { ok: false, reason };
}

function looksLikeSvg(buffer) {
  const head = buffer.subarray(0, Math.min(buffer.length, 2048)).toString('utf8').replace(/^\uFEFF/, '').trimStart();
  if (!head.startsWith('<')) return false;
  return (
    /^<svg[\s>]/i.test(head) ||
    (/^<\?xml/i.test(head) && /<svg[\s>]/i.test(head)) ||
    /^<!doctype svg/i.test(head)
  );
}

function isHeif(buffer) {
  if (buffer.length < 12) return false;
  if (buffer.toString('latin1', 4, 8) !== 'ftyp') return false;
  return HEIF_BRANDS.has(buffer.toString('latin1', 8, 12).toLowerCase());
}

/**
 * Decides what a file actually is from its magic bytes and reads its pixel
 * dimensions from the header. Filenames, declared MIME types and extension are
 * never consulted. Original bytes are not modified.
 *
 * @param {unknown} buffer
 * @returns {{ ok: true, mime: string, ext: string, width: number, height: number } | { ok: false, reason: keyof typeof SNIFF_MESSAGES }}
 */
export function sniffImage(buffer) {
  if (!Buffer.isBuffer(buffer)) return failure('unsupported');
  if (buffer.length === 0) return failure('empty');
  if (looksLikeSvg(buffer)) return failure('svg');
  if (buffer.length >= 6 && /^GIF8[79]a$/.test(buffer.toString('latin1', 0, 6))) return failure('gif');
  if (isHeif(buffer)) return failure('heic');
  if (buffer.length < 12) return failure('truncated');

  let kind;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    kind = 'jpeg';
    if (buffer.lastIndexOf(JPEG_EOI) < 2) return failure('truncated');
  } else if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    kind = 'png';
    if (buffer.lastIndexOf(PNG_IEND) < 8) return failure('truncated');
  } else if (
    buffer.toString('latin1', 0, 4) === 'RIFF' &&
    buffer.toString('latin1', 8, 12) === 'WEBP'
  ) {
    kind = 'webp';
    const declaredSize = buffer.readUInt32LE(4);
    if (declaredSize < 12 || declaredSize + 8 > buffer.length) return failure('truncated');
  } else {
    return failure('unsupported');
  }

  let dimensions;
  try {
    dimensions = imageSize(buffer);
  } catch {
    return failure('truncated');
  }

  const format = ALLOWED[kind];
  if (dimensions?.type !== format.sizeType) return failure('unsupported');

  const { width, height } = dimensions;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return failure('truncated');
  }

  return { ok: true, mime: format.mime, ext: format.ext, width, height };
}

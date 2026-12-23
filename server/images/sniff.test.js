import { describe, expect, it } from 'vitest';
import { sniffImage } from './sniff.js';
import {
  GIF_BUFFER,
  HEIC_BUFFER,
  SVG_BUFFER,
  TINY_JPEG,
  TINY_PNG,
  makeWebp,
} from './test-fixtures.js';

describe('sniffImage', () => {
  it('accepts a real JPEG and reports its dimensions', () => {
    const result = sniffImage(TINY_JPEG);

    expect(result).toEqual({ ok: true, mime: 'image/jpeg', ext: 'jpg', width: 1, height: 1 });
  });

  it('accepts a real PNG and reports its dimensions', () => {
    const result = sniffImage(TINY_PNG);

    expect(result).toEqual({ ok: true, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  });

  it('accepts a WebP and reports its dimensions', () => {
    const result = sniffImage(makeWebp(5, 4));

    expect(result).toEqual({ ok: true, mime: 'image/webp', ext: 'webp', width: 5, height: 4 });
  });

  it('decides type from the bytes, so a JPEG named like a PNG is still a JPEG', () => {
    // The sniffer never sees a filename. A server route passes only the bytes,
    // so declared MIME and extension cannot change the outcome.
    const result = sniffImage(TINY_JPEG);

    expect(result.ok).toBe(true);
    expect(result.mime).toBe('image/jpeg');
    expect(result.ext).toBe('jpg');
  });

  it('rejects SVG', () => {
    expect(sniffImage(SVG_BUFFER)).toMatchObject({ ok: false, reason: 'svg' });
  });

  it('rejects GIF', () => {
    expect(sniffImage(GIF_BUFFER)).toMatchObject({ ok: false, reason: 'gif' });
  });

  it('rejects HEIC / HEIF containers', () => {
    expect(sniffImage(HEIC_BUFFER)).toMatchObject({ ok: false, reason: 'heic' });
  });

  it('rejects a truncated JPEG', () => {
    expect(sniffImage(TINY_JPEG.subarray(0, 24))).toMatchObject({ ok: false, reason: 'truncated' });
  });

  it('rejects a truncated PNG', () => {
    expect(sniffImage(TINY_PNG.subarray(0, 24))).toMatchObject({ ok: false, reason: 'truncated' });
  });

  it('rejects a truncated WebP whose declared size exceeds the buffer', () => {
    expect(sniffImage(makeWebp().subarray(0, 18))).toMatchObject({ ok: false, reason: 'truncated' });
  });

  it('rejects an empty buffer', () => {
    expect(sniffImage(Buffer.alloc(0))).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('rejects a non-image buffer', () => {
    const text = Buffer.from('This is clearly not a photograph at all, just plain text.', 'utf8');

    expect(sniffImage(text)).toMatchObject({ ok: false, reason: 'unsupported' });
  });

  it('rejects a non-buffer input', () => {
    expect(sniffImage('not a buffer')).toMatchObject({ ok: false, reason: 'unsupported' });
    expect(sniffImage(null)).toMatchObject({ ok: false, reason: 'unsupported' });
  });
});

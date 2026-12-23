/**
 * Tiny valid image buffers for image-pipeline tests only. Not imported by
 * server code. JPEG and PNG are real 1x1 images; the WebP is a minimal VP8X
 * container carrying just the canvas dimensions and no pixel bitstream, which
 * is enough for magic-byte inspection and dimension parsing.
 */

export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

export const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
  'base64',
);

/**
 * @param {number} width
 * @param {number} height
 * @returns {Buffer}
 */
export function makeWebp(width = 3, height = 2) {
  const buffer = Buffer.alloc(30);
  buffer.write('RIFF', 0, 'latin1');
  buffer.writeUInt32LE(22, 4);
  buffer.write('WEBP', 8, 'latin1');
  buffer.write('VP8X', 12, 'latin1');
  buffer.writeUInt32LE(10, 16);
  buffer.writeUInt8(0, 20);
  // VP8X: flags (1 byte), reserved (3 bytes), width-1 (3 bytes), height-1 (3 bytes).
  buffer.writeUIntLE(width - 1, 24, 3);
  buffer.writeUIntLE(height - 1, 27, 3);
  return buffer;
}

export const SVG_BUFFER = Buffer.from(
  '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
  'utf8',
);

export const GIF_BUFFER = Buffer.concat([
  Buffer.from('GIF89a', 'latin1'),
  Buffer.from([0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x2c, 0x00]),
]);

export const HEIC_BUFFER = (() => {
  const buffer = Buffer.alloc(24);
  buffer.writeUInt32BE(24, 0);
  buffer.write('ftyp', 4, 'latin1');
  buffer.write('heic', 8, 'latin1');
  buffer.writeUInt32BE(0, 12);
  buffer.write('mif1heic', 16, 'latin1');
  return buffer;
})();

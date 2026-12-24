import { describe, expect, it } from 'vitest';
import { imageUrl, listingImageUrls } from './images';

describe('image URL helpers', () => {
  it('encodes image ids and builds listing photo URL lists', () => {
    expect(imageUrl('img-1')).toBe('/api/images/img-1');
    expect(imageUrl('a/b')).toBe('/api/images/a%2Fb');
    expect(listingImageUrls(['img-1', 'img-2'])).toEqual([
      '/api/images/img-1',
      '/api/images/img-2',
    ]);
    expect(listingImageUrls(undefined)).toEqual([]);
    expect(listingImageUrls(null)).toEqual([]);
  });
});

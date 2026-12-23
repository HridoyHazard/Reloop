import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMemoryDatabase } from './memory.js';
import { connectMongoDatabase } from './mongo.js';

/**
 * One contract, two backends. The in-memory store powers the fast test suite;
 * MongoDB powers the app. If they drift, this suite fails.
 */
function runContract(label, factory) {
  describe(label, () => {
    let things;
    let close;

    beforeAll(async () => {
      const created = await factory();
      close = created.close;
      things = created.database.collection(`things_${Math.random().toString(16).slice(2)}`);
    });

    afterAll(async () => {
      if (close) await close();
    });

    it('generates a UUID id when none is supplied', async () => {
      const inserted = await things.insert({ name: 'battery' });

      expect(inserted._id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(inserted.name).toBe('battery');
    });

    it('keeps a supplied id and the store holds it', async () => {
      const inserted = await things.insert({ _id: 'fixed-id', name: 'screen' });

      expect(inserted._id).toBe('fixed-id');
      expect((await things.findById('fixed-id'))?.name).toBe('screen');
    });

    it('returns null for a missing id', async () => {
      expect(await things.findById('does-not-exist')).toBeNull();
    });

    it('matches nested field paths', async () => {
      await things.insert({ _id: 'nested-1', seller: { name: 'Ada', city: 'London' } });

      expect((await things.findOne({ 'seller.city': 'London' }))?._id).toBe('nested-1');
      expect(await things.findOne({ 'seller.city': 'Leeds' })).toBeNull();
    });

    it('filters with $in, $ne, $gte and $lte inside one bucket', async () => {
      for (const [index, price] of [100, 200, 300, 400].entries()) {
        await things.insert({ bucket: 'range', price, tag: `t${index}` });
      }

      const inRange = await things.findMany({ bucket: 'range', price: { $gte: 200, $lte: 300 } });
      expect(inRange.map((row) => row.price).sort()).toEqual([200, 300]);

      const excluded = await things.findMany({ bucket: 'range', tag: { $ne: 't0' } });
      expect(excluded).toHaveLength(3);

      const picked = await things.findMany({ bucket: 'range', tag: { $in: ['t0', 't3'] } });
      expect(picked.map((row) => row.tag).sort()).toEqual(['t0', 't3']);
    });

    it('matches case-insensitive regular expressions', async () => {
      await things.insert({ bucket: 'regex', title: 'iPhone 13 OLED display' });

      const found = await things.findMany({ bucket: 'regex', title: { $regex: 'oled', $options: 'i' } });
      expect(found).toHaveLength(1);

      const upper = await things.findMany({ bucket: 'regex', title: { $regex: 'OLED' } });
      expect(upper).toHaveLength(1);
    });

    it('supports $or across fields', async () => {
      await things.insert({ bucket: 'or', title: 'Pixel 7 screen', brand: 'Google' });

      const found = await things.findMany({
        bucket: 'or',
        $or: [{ title: { $regex: 'pixel', $options: 'i' } }, { brand: 'Nobody' }],
      });

      expect(found).toHaveLength(1);
      expect(found[0].brand).toBe('Google');
    });

    it('sorts ascending and descending on a present field', async () => {
      const sorted = await things.findMany({ bucket: 'range' }, { sort: { price: 1 } });
      expect(sorted.map((row) => row.price)).toEqual([100, 200, 300, 400]);

      const reversed = await things.findMany({ bucket: 'range' }, { sort: { price: -1 } });
      expect(reversed.map((row) => row.price)).toEqual([400, 300, 200, 100]);
    });

    it('applies skip and limit after sorting', async () => {
      const page = await things.findMany({ bucket: 'range' }, { sort: { price: 1 }, skip: 1, limit: 2 });

      expect(page.map((row) => row.price)).toEqual([200, 300]);
    });

    it('merges a patch and returns the updated document', async () => {
      const inserted = await things.insert({ name: 'fan', stock: 3 });
      const updated = await things.update(inserted._id, { stock: 1 });

      expect(updated?.stock).toBe(1);
      expect(updated?.name).toBe('fan');
      expect((await things.findById(inserted._id))?.stock).toBe(1);
    });

    it('sets nested fields from a dotted patch key', async () => {
      const inserted = await things.insert({ moderation: { state: 'none' } });
      const updated = await things.update(inserted._id, { 'moderation.state': 'removed' });

      expect(updated?.moderation.state).toBe('removed');
    });

    it('returns null when updating an unknown id', async () => {
      expect(await things.update('nope', { stock: 1 })).toBeNull();
    });

    it('updates only the first document matching a filter', async () => {
      const first = await things.insert({ bucket: 'atomic', status: 'active', version: 1 });
      await things.insert({ bucket: 'atomic', status: 'active', version: 2 });

      const updated = await things.updateWhere(
        { _id: first._id, status: 'active' },
        { status: 'reserved' },
      );

      expect(updated).toMatchObject({ _id: first._id, status: 'reserved', version: 1 });
      expect((await things.findById(first._id))?.status).toBe('reserved');

      const stale = await things.updateWhere(
        { _id: first._id, status: 'active' },
        { status: 'sold' },
      );
      expect(stale).toBeNull();
      expect((await things.findById(first._id))?.status).toBe('reserved');
    });

    it('returns null from a filtered update when nothing matches', async () => {
      expect(await things.updateWhere({ bucket: 'no-such-bucket' }, { status: 'x' })).toBeNull();
    });

    it('deletes and reports whether a document existed', async () => {
      const inserted = await things.insert({ name: 'hinge' });

      expect(await things.delete(inserted._id)).toBe(true);
      expect(await things.delete(inserted._id)).toBe(false);
      expect(await things.findById(inserted._id)).toBeNull();
    });

    it('counts with and without a filter', async () => {
      expect(await things.count()).toBeGreaterThan(0);
      expect(await things.count({ bucket: 'range' })).toBe(4);
      expect(await things.count({ bucket: 'range', price: { $gte: 300 } })).toBe(2);
      expect(await things.count({ bucket: 'range', price: 999999 })).toBe(0);
    });

    it('does not let callers mutate stored documents through a returned reference', async () => {
      const inserted = await things.insert({ name: 'ssd', stock: 2 });
      const fetched = await things.findById(inserted._id);
      fetched.stock = 99;

      expect((await things.findById(inserted._id))?.stock).toBe(2);
    });
  });
}

runContract('memory store', async () => ({
  database: createMemoryDatabase(),
  close: null,
}));

const mongoUri = process.env.MONGODB_TEST_URI;

if (mongoUri) {
  runContract('mongo store', async () => {
    const connected = await connectMongoDatabase({
      uri: mongoUri,
      database: process.env.MONGODB_TEST_DB || 'reloop-test',
    });

    return { database: connected.database, close: connected.close };
  });
} else {
  describe('mongo store', () => {
    it('is skipped until MONGODB_TEST_URI is set', () => {
      expect(mongoUri).toBeUndefined();
    });
  });
}

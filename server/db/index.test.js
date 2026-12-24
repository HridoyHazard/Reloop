import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./mongo.js', () => ({
  connectMongoDatabase: vi.fn(),
  createMongoDatabase: vi.fn(),
}));

import { connectMongoDatabase } from './mongo.js';
import { openDatabase } from './index.js';

const mockedConnect = vi.mocked(connectMongoDatabase);

beforeEach(() => {
  mockedConnect.mockReset();
});

describe('openDatabase', () => {
  it('returns the in-memory adapter when forced or STORAGE=memory', async () => {
    const forced = await openDatabase({ env: {}, forceMemory: true });
    expect(forced.mongoDb).toBeNull();
    expect(forced.repositories.users).toBeDefined();
    expect(forced.repositories.webhookEvents).toBeDefined();
    await expect(forced.close()).resolves.toBeUndefined();

    const configured = await openDatabase({ env: { STORAGE: 'memory' } });
    expect(configured.mongoDb).toBeNull();
    expect(configured.repositories.listings).toBeDefined();
  });

  it('throws a helpful error when MONGODB_URI is missing or blank', async () => {
    await expect(openDatabase({ env: {} })).rejects.toThrow(/MONGODB_URI is not configured/);
    await expect(openDatabase({ env: { MONGODB_URI: '   ' } })).rejects.toThrow(
      /MONGODB_URI is not configured/,
    );
    expect(mockedConnect).not.toHaveBeenCalled();
  });

  it('connects to MongoDB with the configured or default app database', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const database = { collection: vi.fn(() => ({})) };
    mockedConnect.mockResolvedValue({ database, mongoDb: { db: database }, close });

    const custom = await openDatabase({
      env: { MONGODB_URI: '  mongodb://localhost:27017  ', MONGODB_APP_DB: ' custom_db ' },
    });
    expect(mockedConnect).toHaveBeenLastCalledWith({
      uri: 'mongodb://localhost:27017',
      database: 'custom_db',
    });
    expect(custom.mongoDb).toEqual({ db: database });
    expect(custom.repositories.orders).toBeDefined();
    expect(custom.close).toBe(close);

    await openDatabase({ env: { MONGODB_URI: 'mongodb://localhost:27017', MONGODB_APP_DB: '  ' } });
    expect(mockedConnect).toHaveBeenLastCalledWith({
      uri: 'mongodb://localhost:27017',
      database: 'reloop',
    });
  });
});

import { createMemoryDatabase } from './memory.js';
import { connectMongoDatabase } from './mongo.js';

export { createMemoryDatabase } from './memory.js';
export { connectMongoDatabase, createMongoDatabase } from './mongo.js';
export { ensureIndexes } from './indexes.js';

export const COLLECTION_NAMES = [
  'users',
  'sessions',
  'parts',
  'tradeIns',
  'listings',
  'orders',
  'images',
  'reports',
  'notifications',
  'savedSearches',
  'payments',
  'auditLog',
  'webhookEvents',
];

/**
 * Binds every collection name to a store. Domain modules receive this object
 * and never touch the driver directly.
 */
export function createRepositories(database) {
  const repositories = {};
  for (const name of COLLECTION_NAMES) {
    repositories[name] = database.collection(name);
  }
  return repositories;
}

export const MEMORY_DATABASE = 'memory';

/**
 * Decides where data lives: an explicit in-memory database for tests and
 * `STORAGE=memory`, otherwise MongoDB using `MONGODB_URI` and `MONGODB_APP_DB`.
 */
export async function openDatabase({ env = process.env, forceMemory = false } = {}) {
  if (forceMemory || env.STORAGE === 'memory') {
    const database = createMemoryDatabase();
    return { database, repositories: createRepositories(database), mongoDb: null, close: async () => {} };
  }

  const uri = env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Set it in .env, or use STORAGE=memory for local demos and tests.',
    );
  }

  const connected = await connectMongoDatabase({
    uri,
    database: env.MONGODB_APP_DB?.trim() || 'reloop',
  });

  return {
    database: connected.database,
    repositories: createRepositories(connected.database),
    mongoDb: connected.mongoDb,
    close: connected.close,
  };
}

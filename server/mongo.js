import { MongoClient } from 'mongodb';

const DEFAULT_DATABASE = 'design-system';
let clientPromise = null;
let activeClient = null;

/**
 * Reads MongoDB settings from the environment. The URI is required; the
 * database name defaults to `design-system`.
 */
export function getMongoConfig() {
  const uri = process.env.MONGODB_URI?.trim();
  const database = process.env.MONGODB_DB?.trim() || DEFAULT_DATABASE;

  if (!uri) {
    throw new Error('MONGODB_URI is not configured. Copy .env.example to .env and set it.');
  }

  return { uri, database };
}

/**
 * Lazily connects once and reuses the client for the life of the process.
 */
export async function getMongoClient() {
  if (!clientPromise) {
    const { uri } = getMongoConfig();
    const candidate = new MongoClient(uri, {
      appName: 'reloop-tech',
      serverSelectionTimeoutMS: 10_000,
      connectTimeoutMS: 10_000,
      maxPoolSize: 10,
    });

    clientPromise = candidate
      .connect()
      .then((connected) => {
        activeClient = connected;
        return connected;
      })
      .catch(async (error) => {
        clientPromise = null;
        await candidate.close().catch(() => {});
        throw error;
      });
  }

  return clientPromise;
}

export async function getMongoDb() {
  const { database } = getMongoConfig();
  const client = await getMongoClient();
  return client.db(database);
}

export async function pingMongo() {
  const startedAt = Date.now();
  const db = await getMongoDb();
  const result = await db.command({ ping: 1 });

  return {
    ok: result.ok === 1,
    database: db.databaseName,
    latencyMs: Date.now() - startedAt,
  };
}

export async function closeMongo() {
  if (!activeClient) return;
  await activeClient.close();
  activeClient = null;
  clientPromise = null;
}

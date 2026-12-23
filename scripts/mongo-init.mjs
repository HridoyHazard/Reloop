import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { closeMongo, getMongoDb } from '../server/mongo.js';

dotenv.config({ quiet: true });

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokensPath = path.join(root, 'src/styles/tokens.css');
const masterPath = path.join(root, 'design-system/reloop-tech/MASTER.md');

function parseTokens(css) {
  const rootStart = css.indexOf(':root');
  if (rootStart === -1) {
    throw new Error('Could not find the :root block in src/styles/tokens.css');
  }

  const tokens = [];
  let group = 'Ungrouped';

  for (const line of css.slice(rootStart).split(/\r?\n/)) {
    const comment = line.match(/^\s*\/\*\s*(.+?)\s*\*\/\s*$/);
    if (comment) {
      if (!comment[1].startsWith('=')) group = comment[1];
      continue;
    }

    const declaration = line.match(/^\s*--([a-z0-9-]+)\s*:\s*(.+?);\s*$/i);
    if (!declaration) continue;

    tokens.push({
      name: `--${declaration[1]}`,
      value: declaration[2].trim(),
      group,
    });
  }

  return tokens;
}

const tokens = parseTokens(fs.readFileSync(tokensPath, 'utf8'));
if (tokens.length === 0) {
  throw new Error('No design tokens were parsed from src/styles/tokens.css');
}

const master = fs.readFileSync(masterPath, 'utf8');
const now = new Date();

try {
  const db = await getMongoDb();
  const tokensCollection = db.collection('tokens');
  const documentsCollection = db.collection('documents');
  const metaCollection = db.collection('meta');

  await Promise.all([
    tokensCollection.createIndex({ name: 1 }, { unique: true }),
    tokensCollection.createIndex({ group: 1 }),
    documentsCollection.createIndex({ slug: 1 }, { unique: true }),
    metaCollection.createIndex({ key: 1 }, { unique: true }),
  ]);

  const names = tokens.map((token) => token.name);
  await tokensCollection.bulkWrite(
    tokens.map((token) => ({
      updateOne: {
        filter: { name: token.name },
        update: {
          $set: {
            ...token,
            source: 'src/styles/tokens.css',
            updatedAt: now,
          },
        },
        upsert: true,
      },
    })),
  );

  // Drop tokens that were removed from tokens.css so the database mirrors source.
  await tokensCollection.deleteMany({
    source: 'src/styles/tokens.css',
    name: { $nin: names },
  });

  await documentsCollection.updateOne(
    { slug: 'design-system-master' },
    {
      $set: {
        slug: 'design-system-master',
        title: 'ReLoop Tech — Design System Master File',
        path: 'design-system/reloop-tech/MASTER.md',
        format: 'markdown',
        content: master,
        updatedAt: now,
      },
    },
    { upsert: true },
  );

  await metaCollection.updateOne(
    { key: 'design-system' },
    {
      $set: {
        key: 'design-system',
        project: 'reloop-tech',
        database: db.databaseName,
        tokenCount: tokens.length,
        documentCount: 1,
        sources: ['src/styles/tokens.css', 'design-system/reloop-tech/MASTER.md'],
        seededAt: now,
      },
    },
    { upsert: true },
  );

  const [tokenCount, documentCount] = await Promise.all([
    tokensCollection.countDocuments(),
    documentsCollection.countDocuments(),
  ]);

  process.stdout.write(`MongoDB database: ${db.databaseName}\n`);
  process.stdout.write(`Tokens seeded:    ${tokenCount}\n`);
  process.stdout.write(`Documents seeded: ${documentCount}\n`);
  process.stdout.write('Collections:      tokens, documents, meta\n');
} finally {
  await closeMongo();
}

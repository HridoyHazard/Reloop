import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { seedAdmin } from './auth/seed-admin.js';
import { ensureIndexes, openDatabase } from './db/index.js';
import { seedParts } from './domain/parts.js';

dotenv.config({ quiet: true });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataFile = process.env.RELOOP_DATA_FILE || path.join(__dirname, 'data/bookings.json');
const staticDir = path.resolve(__dirname, '../dist');
const port = Number(process.env.PORT) || 8787;

const { repositories, mongoDb, close } = await openDatabase();
if (mongoDb) {
  await ensureIndexes(mongoDb);
}

const seed = await seedAdmin({ repositories });
if (!seed.skipped) {
  process.stdout.write(
    seed.created
      ? `Seeded admin account from ADMIN_EMAIL\n`
      : seed.promoted
        ? `Promoted existing account to admin from ADMIN_EMAIL\n`
        : `Admin account from ADMIN_EMAIL is ready\n`,
  );
}

const partsSeed = await seedParts({ repositories });
if (partsSeed.inserted > 0) {
  process.stdout.write(`Seeded ${partsSeed.inserted} exchange parts\n`);
}

const secureCookies =
  process.env.SECURE_COOKIES === 'true' || (process.env.PUBLIC_BASE_URL?.trim().startsWith('https://') ?? false);

import { createPaymentProviderFromEnv } from './payments/stripe.js';

const app = createApp({
  dataFile,
  staticDir,
  repositories,
  secureCookies,
  paymentProvider: createPaymentProviderFromEnv({ env: process.env }),
});

const server = app.listen(port, () => {
  process.stdout.write(`ReLoop Tech running at http://localhost:${port}\n`);
});

let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(async () => {
    await close().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

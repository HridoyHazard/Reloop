import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { seedAdmin } from '../server/auth/seed-admin.js';
import { openDatabase } from '../server/db/index.js';
import { seedParts } from '../server/domain/parts.js';
import { createRecordedProvider } from '../server/payments/stripe.js';

// E2E entry point: an isolated in-memory server that serves the built SPA from
// dist/. It never connects to MongoDB, never loads .env credentials, disables
// request rate limits so the suite can register several test accounts, and
// seeds a known admin from the Playwright config environment.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataFile = process.env.RELOOP_DATA_FILE || path.join(__dirname, '../server/data/e2e-bookings.json');
const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../server/uploads/e2e');
const staticDir = path.resolve(__dirname, '../dist');
const port = Number(process.env.PORT) || 8799;

fs.rmSync(dataFile, { force: true });
fs.rmSync(uploadDir, { recursive: true, force: true });

const { repositories, close } = await openDatabase({ forceMemory: true });

const seed = await seedAdmin({ repositories, env: process.env });
if (!seed.skipped) {
  process.stdout.write(
    seed.created
      ? 'Seeded admin account from ADMIN_EMAIL\n'
      : seed.promoted
        ? 'Promoted existing account to admin from ADMIN_EMAIL\n'
        : 'Admin account from ADMIN_EMAIL is ready\n',
  );
}
await seedParts({ repositories });

const app = createApp({
  dataFile,
  staticDir,
  repositories,
  uploadDir,
  rateLimit: false,
  secureCookies: false,
  paymentProvider: createRecordedProvider(),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${port}`,
  allowedOrigins: [`http://127.0.0.1:${port}`, `http://localhost:${port}`],
});

const server = app.listen(port, () => {
  process.stdout.write(`ReLoop Tech E2E server running at http://127.0.0.1:${port}\n`);
});

function shutdown() {
  server.close(async () => {
    await close().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
